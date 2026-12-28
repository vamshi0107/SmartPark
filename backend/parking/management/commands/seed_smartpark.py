from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.utils import timezone

from ocr_logs.mongo import log_ocr_event
from parking.models import ParkingSession, ParkingSlot, ParkingZone, Vehicle

User = get_user_model()


class Command(BaseCommand):
    help = "Seed SmartPark with demo users, zones, slots, parking sessions, and OCR logs."

    def handle(self, *args, **options):
        # 1. Users (always ensure employee_id & phone_number are populated)
        admin_user, created_admin = User.objects.get_or_create(
            username="admin",
            defaults={
                "email": "admin@smartpark.local",
                "role": User.Role.ADMIN,
                "is_staff": True,
                "is_superuser": True,
                "first_name": "Sai",
                "last_name": "Vamshi",
                "employee_id": "ADM-001",
                "phone_number": "+91 8143225260",
            },
        )
        if created_admin:
            admin_user.set_password("admin123")
            admin_user.save()
        elif not admin_user.employee_id:
            admin_user.employee_id = "ADM-001"
            admin_user.phone_number = admin_user.phone_number or "+91 8143225260"
            admin_user.save(update_fields=["employee_id", "phone_number"])

        operator, created_op = User.objects.get_or_create(
            username="operator",
            defaults={
                "email": "ramesh@smartpark.local",
                "role": User.Role.OPERATOR,
                "first_name": "Ramesh",
                "last_name": "Reddy",
                "employee_id": "OP-101",
                "phone_number": "+91 9848012345",
                "shift": "morning",
            },
        )
        if created_op:
            operator.set_password("operator123")
            operator.save()
        else:
            changed = []
            if not operator.employee_id:
                operator.employee_id = "OP-101"
                changed.append("employee_id")
            if not operator.phone_number:
                operator.phone_number = "+91 9848012345"
                changed.append("phone_number")
            if operator.full_name == "Gate Operator":
                operator.first_name = "Ramesh"
                operator.last_name = "Reddy"
                changed.extend(["first_name", "last_name"])
            if changed:
                operator.save(update_fields=changed)

        operator2, created_op2 = User.objects.get_or_create(
            username="operator2",
            defaults={
                "email": "priya@smartpark.local",
                "role": User.Role.OPERATOR,
                "first_name": "Priya",
                "last_name": "Sharma",
                "employee_id": "OP-102",
                "phone_number": "+91 9701122334",
                "shift": "evening",
            },
        )
        if created_op2:
            operator2.set_password("operator123")
            operator2.save()
        elif operator2.shift != "evening":
            operator2.shift = "evening"
            operator2.save(update_fields=["shift"])

        # 2. Zones
        floor_a, _ = ParkingZone.objects.get_or_create(
            name="Floor A (Cars)",
            defaults={
                "vehicle_type": "car",
                "hourly_rate": Decimal("40.00"),
                "description": "Covered four-wheeler zone near Main Gate",
            },
        )
        floor_b, _ = ParkingZone.objects.get_or_create(
            name="Floor B (Bikes)",
            defaults={
                "vehicle_type": "bike",
                "hourly_rate": Decimal("20.00"),
                "description": "Two-wheeler quick-exit zone",
            },
        )

        # 3. Slots (12 cars + 8 bikes = 20 slots) with distance_from_gate in meters
        car_slots = {}
        for i in range(1, 13):
            code = f"A-{i:02d}"
            dist = 10 + (i - 1) * 8
            slot, _ = ParkingSlot.objects.update_or_create(
                slot_code=code,
                defaults={
                    "zone": floor_a,
                    "vehicle_type": "car",
                    "distance_from_gate": dist,
                },
            )
            car_slots[code] = slot

        bike_slots = {}
        for i in range(1, 9):
            code = f"B-{i:02d}"
            dist = 8 + (i - 1) * 6
            slot, _ = ParkingSlot.objects.update_or_create(
                slot_code=code,
                defaults={
                    "zone": floor_b,
                    "vehicle_type": "bike",
                    "distance_from_gate": dist,
                },
            )
            bike_slots[code] = slot

        if ParkingSession.objects.exists():
            self.stdout.write(self.style.WARNING("Sessions already exist; skipping sample session seed."))
            return

        now = timezone.now()

        # 4. Seed completed sessions (for revenue & peak-hour charts)
        completed_samples = [
            ("TS09CD2210", "car", "A-04", 7, 2, 95.8, False),
            ("AP28JK9031", "car", "A-05", 6, 3, 93.4, False),
            ("TS07LM8812", "car", "A-06", 5, 1, 88.2, True),
            ("MH12TR8832", "car", "A-07", 4, 2, 96.1, False),
            ("TS08EX1140", "bike", "B-03", 5, 2, 94.5, False),
            ("TS09LP7721", "bike", "B-04", 3, 1, 97.2, False),
            ("AP09MN5502", "bike", "B-05", 2, 1, 91.0, False),
        ]

        for plate, v_type, slot_code, hrs_ago, duration_hrs, conf, override in completed_samples:
            slot = car_slots[slot_code] if v_type == "car" else bike_slots[slot_code]
            vehicle, _ = Vehicle.objects.get_or_create(plate_number=plate, defaults={"vehicle_type": v_type})
            entry_dt = now - timedelta(hours=hrs_ago)
            exit_dt = entry_dt + timedelta(hours=duration_hrs)
            amount = slot.zone.hourly_rate * Decimal(duration_hrs)
            detected = plate[:-1] + "O" if override else plate
            session = ParkingSession.objects.create(
                vehicle=vehicle,
                slot=slot,
                entry_time=entry_dt,
                exit_time=exit_dt,
                duration_mins=duration_hrs * 60,
                billed_hours=duration_hrs,
                amount_charged=amount,
                status=ParkingSession.Status.COMPLETED,
                entry_operator=operator,
                exit_operator=operator,
                detected_plate=detected,
                manual_override=override,
            )
            log_ocr_event(
                {
                    "session_id": session.id,
                    "event_type": "ENTRY",
                    "detected_plate": detected,
                    "final_plate": plate,
                    "manual_override": override,
                    "confidence": conf,
                    "processing_time_ms": 340 if not override else 415,
                    "ocr_engine": "opencv+tesseract",
                    "operator": operator.username,
                }
            )

        # 5. Seed active sessions (so Live Grid shows occupied slots immediately; A-03 stays FREE for demo!)
        active_samples = [
            ("TS07FG4412", "car", "A-01", 95, 96.4),
            ("AP28XZ1099", "car", "A-02", 42, 94.9),
            ("TS09PQ5531", "car", "A-08", 130, 95.2),
            ("KA01AB9922", "car", "A-09", 25, 97.0),
            ("TS08BK3310", "bike", "B-01", 55, 93.8),
            ("TS09BK7745", "bike", "B-02", 18, 95.6),
        ]

        for plate, v_type, slot_code, mins_ago, conf in active_samples:
            slot = car_slots[slot_code] if v_type == "car" else bike_slots[slot_code]
            vehicle, _ = Vehicle.objects.get_or_create(plate_number=plate, defaults={"vehicle_type": v_type})
            slot.is_occupied = True
            slot.save(update_fields=["is_occupied"])
            session = ParkingSession.objects.create(
                vehicle=vehicle,
                slot=slot,
                entry_time=now - timedelta(minutes=mins_ago),
                status=ParkingSession.Status.ACTIVE,
                entry_operator=operator,
                detected_plate=plate,
                manual_override=False,
            )
            log_ocr_event(
                {
                    "session_id": session.id,
                    "event_type": "ENTRY",
                    "detected_plate": plate,
                    "final_plate": plate,
                    "manual_override": False,
                    "confidence": conf,
                    "processing_time_ms": 365,
                    "ocr_engine": "opencv+tesseract",
                    "operator": operator.username,
                }
            )

        self.stdout.write(
            self.style.SUCCESS(
                "SmartPark seeded! Demo logins -> admin / admin123 | operator / operator123"
            )
        )
