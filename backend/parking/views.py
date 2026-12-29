from django.db import transaction
from django.db.models import Count, Prefetch, Q
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminRole
from ocr_logs.mongo import log_ocr_event

from .models import ParkingSession, ParkingSlot, ParkingZone, Vehicle
from .serializers import (
    EntryRequestSerializer,
    ExitRequestSerializer,
    ParkingSessionSerializer,
    ParkingSlotSerializer,
    ParkingZoneSerializer,
)


def pick_recommended_slot(slot_qs, vehicle_type: str, strategy: str = "nearest"):
    """Selects the optimal free slot using the chosen strategy."""
    if strategy == "balanced":
        best_zone = (
            ParkingZone.objects.filter(vehicle_type=vehicle_type)
            .annotate(free_count=Count("slots", filter=Q(slots__is_occupied=False)))
            .filter(free_count__gt=0)
            .order_by("-free_count", "name")
            .first()
        )
        if best_zone:
            picked = (
                slot_qs.filter(zone=best_zone)
                .order_by("distance_from_gate", "slot_code")
                .first()
            )
            if picked:
                return picked
    return slot_qs.order_by("distance_from_gate", "slot_code").first()


class ZoneListCreateView(generics.ListCreateAPIView):
    queryset = ParkingZone.objects.prefetch_related("slots").all()
    serializer_class = ParkingZoneSerializer

    def get_permissions(self):
        if self.request.method == "POST":
            return [IsAdminRole()]
        return [permissions.IsAuthenticated()]


class SlotListView(generics.ListAPIView):
    serializer_class = ParkingSlotSerializer

    def get_queryset(self):
        active_sessions = ParkingSession.objects.select_related(
            "vehicle", "slot__zone"
        ).filter(status=ParkingSession.Status.ACTIVE)
        qs = ParkingSlot.objects.select_related("zone").prefetch_related(
            Prefetch(
                "sessions",
                queryset=active_sessions,
                to_attr="prefetched_active_sessions",
            )
        ).all()
        vehicle_type = self.request.query_params.get("vehicle_type")
        is_occupied = self.request.query_params.get("is_occupied")
        zone_id = self.request.query_params.get("zone")
        if vehicle_type:
            qs = qs.filter(vehicle_type=vehicle_type)
        if zone_id:
            qs = qs.filter(zone_id=zone_id)
        if is_occupied in ("true", "false"):
            qs = qs.filter(is_occupied=(is_occupied == "true"))
        return qs

    def list(self, request, *args, **kwargs):
        slots = list(self.get_queryset())
        serializer = self.get_serializer(slots, many=True)
        total = len(slots)
        occupied = sum(1 for s in slots if s.is_occupied)
        return Response(
            {
                "summary": {
                    "total_slots": total,
                    "occupied_slots": occupied,
                    "free_slots": total - occupied,
                },
                "slots": serializer.data,
            }
        )

class SessionListView(generics.ListAPIView):
    serializer_class = ParkingSessionSerializer

    def get_queryset(self):
        qs = ParkingSession.objects.select_related(
            "vehicle", "slot", "slot__zone", "entry_operator", "exit_operator"
        ).all()
        plate = self.request.query_params.get("plate")
        session_status = self.request.query_params.get("status")
        if plate:
            qs = qs.filter(vehicle__plate_number__icontains=plate.upper().replace(" ", ""))
        if session_status in (ParkingSession.Status.ACTIVE, ParkingSession.Status.COMPLETED):
            qs = qs.filter(status=session_status)
        return qs


class MyShiftSummaryView(APIView):
    """Scoped strictly to the logged-in operator's own shift activity today."""

    def get(self, request):
        from decimal import Decimal
        from django.db.models import Sum

        now = timezone.localtime(timezone.now())
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

        entries_qs = ParkingSession.objects.filter(
            entry_operator=request.user,
            entry_time__gte=today_start,
        )
        exits_qs = ParkingSession.objects.filter(
            exit_operator=request.user,
            status=ParkingSession.Status.COMPLETED,
            exit_time__gte=today_start,
        )

        by_mode = {}
        for mode_key in ("cash", "upi", "card"):
            total = exits_qs.filter(payment_mode=mode_key).aggregate(t=Sum("amount_charged"))["t"] or Decimal("0.00")
            by_mode[mode_key] = float(total)

        total_collected = exits_qs.aggregate(t=Sum("amount_charged"))["t"] or Decimal("0.00")
        return Response(
            {
                "operator": {
                    "username": request.user.username,
                    "full_name": request.user.full_name,
                    "employee_id": request.user.employee_id,
                    "phone_number": request.user.phone_number,
                    "role": request.user.role,
                },
                "date": today_start.date().isoformat(),
                "entries_today": entries_qs.count(),
                "exits_today": exits_qs.count(),
                "overrides_today": entries_qs.filter(manual_override=True).count(),
                "total_collected": float(total_collected),
                "payment_breakdown": by_mode,
            }
        )


class ReceiptListView(APIView):
    """Admin-only ledger of every completed receipt with full operator details."""

    permission_classes = (IsAdminRole,)

    def get(self, request):
        from decimal import Decimal
        from django.db.models import Sum

        qs = ParkingSession.objects.select_related(
            "vehicle", "slot", "slot__zone", "entry_operator", "exit_operator"
        ).filter(status=ParkingSession.Status.COMPLETED).order_by("-exit_time", "-id")

        plate = request.query_params.get("plate", "").strip().upper().replace(" ", "")
        receipt_q = request.query_params.get("receipt", "").strip().upper()
        payment_mode = request.query_params.get("payment_mode", "").strip().lower()
        if plate:
            qs = qs.filter(vehicle__plate_number__icontains=plate)
        if receipt_q:
            num_part = receipt_q.replace("SP-", "").lstrip("0")
            if num_part.isdigit():
                qs = qs.filter(pk=int(num_part))
        if payment_mode in ("cash", "upi", "card"):
            qs = qs.filter(payment_mode=payment_mode)

        total_amount = qs.aggregate(total=Sum("amount_charged"))["total"] or Decimal("0.00")
        payment_breakdown = {}
        for mode_key in ("cash", "upi", "card"):
            mode_total = qs.filter(payment_mode=mode_key).aggregate(t=Sum("amount_charged"))["t"] or Decimal("0.00")
            payment_breakdown[mode_key] = float(mode_total)

        data = ParkingSessionSerializer(qs[:200], many=True).data
        return Response(
            {
                "count": qs.count(),
                "total_revenue": float(total_amount),
                "payment_breakdown": payment_breakdown,
                "receipts": data,
            }
        )


class RecommendedSlotView(APIView):
    """Returns the smart auto-assigned slot preview and all free slots for a vehicle type."""

    def get(self, request):
        vehicle_type = request.query_params.get("vehicle_type", "car")
        strategy = request.query_params.get("strategy", "nearest")
        if strategy not in ("nearest", "balanced"):
            strategy = "nearest"

        free_qs = ParkingSlot.objects.select_related("zone").filter(
            is_occupied=False,
            vehicle_type=vehicle_type,
        ).order_by("distance_from_gate", "slot_code")

        recommended = pick_recommended_slot(free_qs, vehicle_type, strategy)
        return Response(
            {
                "vehicle_type": vehicle_type,
                "strategy": strategy,
                "recommended_slot": ParkingSlotSerializer(recommended).data if recommended else None,
                "free_slots": ParkingSlotSerializer(free_qs, many=True).data,
            }
        )


class VehicleEntryView(APIView):
    """Assigns a free slot inside transaction.atomic() with select_for_update() to prevent double-booking."""

    def post(self, request):
        serializer = EntryRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        plate = data["plate_number"]
        v_type = data["vehicle_type"]
        strategy = data.get("allocation_strategy", "nearest")
        detected = data["detected_plate"].upper().replace(" ", "").strip()
        manual_override = bool(detected and detected != plate)

        with transaction.atomic():
            existing = (
                ParkingSession.objects.select_related("slot")
                .filter(vehicle__plate_number=plate, status=ParkingSession.Status.ACTIVE)
                .first()
            )
            if existing:
                return Response(
                    {
                        "detail": f"Vehicle {plate} is already parked in slot {existing.slot.slot_code}.",
                        "session_id": existing.id,
                        "slot_code": existing.slot.slot_code,
                    },
                    status=status.HTTP_409_CONFLICT,
                )

            slot_qs = ParkingSlot.objects.select_for_update().select_related("zone").filter(
                is_occupied=False,
                vehicle_type=v_type,
            )
            preferred = data.get("preferred_slot_code", "").upper().strip()
            slot = slot_qs.filter(slot_code=preferred).first() if preferred else None
            used_mode = "manual-choice" if slot else f"auto-{strategy}"
            if not slot:
                slot = pick_recommended_slot(slot_qs, v_type, strategy)

            if not slot:
                return Response(
                    {"detail": f"No free {v_type} parking slots available."},
                    status=status.HTTP_409_CONFLICT,
                )

            vehicle, created = Vehicle.objects.get_or_create(
                plate_number=plate,
                defaults={
                    "vehicle_type": v_type,
                    "owner_name": data.get("owner_name", ""),
                },
            )
            if not created and data.get("owner_name"):
                vehicle.owner_name = data["owner_name"]
                vehicle.save(update_fields=["owner_name"])

            slot.is_occupied = True
            slot.save(update_fields=["is_occupied"])

            session = ParkingSession.objects.create(
                vehicle=vehicle,
                slot=slot,
                entry_time=timezone.now(),
                status=ParkingSession.Status.ACTIVE,
                entry_operator=request.user,
                detected_plate=detected or plate,
                manual_override=manual_override,
            )

        log_ocr_event(
            {
                "session_id": session.id,
                "event_type": "ENTRY",
                "detected_plate": detected or plate,
                "final_plate": plate,
                "manual_override": manual_override,
                "allocation_mode": used_mode,
                "confidence": data.get("confidence", 0.0),
                "processing_time_ms": data.get("processing_time_ms", 0),
                "ocr_engine": data.get("ocr_engine", "manual"),
                "bbox": data.get("bbox", {}),
                "operator": request.user.username,
            }
        )

        return Response(
            {
                "message": (
                    f"Assigned slot {slot.slot_code} ({slot.distance_from_gate}m from gate) "
                    f"to {plate} via {used_mode}."
                ),
                "allocation_mode": used_mode,
                "session": ParkingSessionSerializer(session).data,
            },
            status=status.HTTP_201_CREATED,
        )


class VehicleExitView(APIView):
    """Closes active session, calculates server-side fee, frees slot, and returns receipt."""

    def post(self, request):
        serializer = ExitRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        plate = data["plate_number"]
        detected = data["detected_plate"].upper().replace(" ", "").strip()
        manual_override = bool(detected and detected != plate)

        with transaction.atomic():
            session = (
                ParkingSession.objects.select_for_update()
                .select_related("vehicle", "slot", "slot__zone")
                .filter(vehicle__plate_number=plate, status=ParkingSession.Status.ACTIVE)
                .first()
            )
            if not session:
                return Response(
                    {"detail": f"No active parking session found for plate {plate}."},
                    status=status.HTTP_404_NOT_FOUND,
                )

            exit_time, duration_mins, billed_hours, amount = session.compute_fee()
            payment_mode = data.get("payment_mode", "upi")
            session.exit_time = exit_time
            session.duration_mins = duration_mins
            session.billed_hours = billed_hours
            session.amount_charged = amount
            session.payment_mode = payment_mode
            session.status = ParkingSession.Status.COMPLETED
            session.exit_operator = request.user
            session.save()

            slot = ParkingSlot.objects.select_for_update().get(pk=session.slot_id)
            slot.is_occupied = False
            slot.save(update_fields=["is_occupied"])

        log_ocr_event(
            {
                "session_id": session.id,
                "event_type": "EXIT",
                "detected_plate": detected or plate,
                "final_plate": plate,
                "manual_override": manual_override,
                "payment_mode": payment_mode,
                "confidence": data.get("confidence", 0.0),
                "processing_time_ms": data.get("processing_time_ms", 0),
                "ocr_engine": data.get("ocr_engine", "manual"),
                "operator": request.user.username,
            }
        )

        serialized = ParkingSessionSerializer(session).data
        return Response(
            {
                "message": f"Checkout complete for {plate}. Slot {slot.slot_code} is now free.",
                "receipt": {
                    **serialized,
                    "receipt_number": f"SP-{session.id:05d}",
                    "currency": "INR",
                },
            }
        )
