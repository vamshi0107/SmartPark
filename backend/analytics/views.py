from decimal import Decimal

from django.db.models import Avg, Count, Sum
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminRole
from ocr_logs.mongo import compute_ocr_stats
from parking.models import ParkingSession, ParkingSlot, ParkingZone


class AnalyticsSummaryView(APIView):
    permission_classes = (IsAdminRole,)

    def get(self, request):
        now = timezone.localtime(timezone.now())
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

        total_slots = ParkingSlot.objects.count()
        occupied_slots = ParkingSlot.objects.filter(is_occupied=True).count()
        occupancy_pct = round((occupied_slots / total_slots) * 100, 1) if total_slots else 0.0

        completed_qs = ParkingSession.objects.filter(status=ParkingSession.Status.COMPLETED)
        today_completed = completed_qs.filter(exit_time__gte=today_start)

        total_revenue = completed_qs.aggregate(total=Sum("amount_charged"))["total"] or Decimal("0.00")
        today_revenue = today_completed.aggregate(total=Sum("amount_charged"))["total"] or Decimal("0.00")
        avg_duration = completed_qs.aggregate(avg=Avg("duration_mins"))["avg"] or 0

        # Hourly entries breakdown (SQLite & MySQL compatible in Python)
        hourly_counts = {hr: 0 for hr in range(8, 22, 2)}
        for dt in ParkingSession.objects.values_list("entry_time", flat=True):
            local_hr = timezone.localtime(dt).hour
            bucket = max(8, min(20, (local_hr // 2) * 2))
            hourly_counts[bucket] = hourly_counts.get(bucket, 0) + 1

        peak_hours = [
            {
                "label": f"{hr if hr <= 12 else hr - 12}{'AM' if hr < 12 else 'PM'}",
                "hour": hr,
                "entries": count,
            }
            for hr, count in sorted(hourly_counts.items())
        ]

        # Zone breakdown
        zone_stats = []
        for z in ParkingZone.objects.annotate(
            total=Count("slots", distinct=True),
        ):
            occ = z.slots.filter(is_occupied=True).count()
            rev = (
                ParkingSession.objects.filter(
                    slot__zone=z,
                    status=ParkingSession.Status.COMPLETED,
                ).aggregate(total=Sum("amount_charged"))["total"]
                or Decimal("0.00")
            )
            zone_stats.append(
                {
                    "zone_name": z.name,
                    "vehicle_type": z.vehicle_type,
                    "hourly_rate": float(z.hourly_rate),
                    "total_slots": z.total,
                    "occupied_slots": occ,
                    "revenue": float(rev),
                }
            )

        ocr_stats = compute_ocr_stats()

        payment_breakdown = {}
        for mode_key in ("cash", "upi", "card"):
            total = completed_qs.filter(payment_mode=mode_key).aggregate(total=Sum("amount_charged"))["total"] or Decimal("0.00")
            payment_breakdown[mode_key] = float(total)

        return Response(
            {
                "total_slots": total_slots,
                "occupied_slots": occupied_slots,
                "free_slots": total_slots - occupied_slots,
                "occupancy_pct": occupancy_pct,
                "active_sessions": ParkingSession.objects.filter(status=ParkingSession.Status.ACTIVE).count(),
                "completed_sessions": completed_qs.count(),
                "revenue_today": float(today_revenue),
                "revenue_total": float(total_revenue),
                "avg_duration_mins": round(float(avg_duration), 1),
                "peak_hours": peak_hours,
                "zone_stats": zone_stats,
                "payment_breakdown": payment_breakdown,
                "ocr_stats": ocr_stats,
            }
        )
