from rest_framework import serializers

from .models import ParkingSession, ParkingSlot, ParkingZone, Vehicle


class ParkingZoneSerializer(serializers.ModelSerializer):
    total_slots = serializers.IntegerField(source="slots.count", read_only=True)
    free_slots = serializers.SerializerMethodField()

    class Meta:
        model = ParkingZone
        fields = ("id", "name", "vehicle_type", "hourly_rate", "description", "total_slots", "free_slots")

    def get_free_slots(self, obj):
        return obj.slots.filter(is_occupied=False).count()


class ParkingSlotSerializer(serializers.ModelSerializer):
    zone_name = serializers.CharField(source="zone.name", read_only=True)
    hourly_rate = serializers.DecimalField(source="zone.hourly_rate", max_digits=8, decimal_places=2, read_only=True)
    active_session = serializers.SerializerMethodField()

    class Meta:
        model = ParkingSlot
        fields = (
            "id",
            "slot_code",
            "zone",
            "zone_name",
            "vehicle_type",
            "hourly_rate",
            "is_occupied",
            "distance_from_gate",
            "active_session",
        )

    def get_active_session(self, obj):
        if not obj.is_occupied:
            return None
        if hasattr(obj, "prefetched_active_sessions"):
            session = (
                obj.prefetched_active_sessions[0]
                if obj.prefetched_active_sessions
                else None
            )
        else:
            session = (
                obj.sessions.select_related("vehicle", "slot__zone")
                .filter(status=ParkingSession.Status.ACTIVE)
                .first()
            )
        if not session:
            return None
        _, duration_mins, billed_hours, amount = session.compute_fee()
        return {
            "session_id": session.id,
            "plate_number": session.vehicle.plate_number,
            "entry_time": session.entry_time,
            "duration_mins": duration_mins,
            "billed_hours": billed_hours,
            "estimated_amount": str(amount),
        }


class ParkingSessionSerializer(serializers.ModelSerializer):
    plate_number = serializers.CharField(source="vehicle.plate_number", read_only=True)
    vehicle_type = serializers.CharField(source="vehicle.vehicle_type", read_only=True)
    slot_code = serializers.CharField(source="slot.slot_code", read_only=True)
    zone_name = serializers.CharField(source="slot.zone.name", read_only=True)
    hourly_rate = serializers.DecimalField(source="slot.zone.hourly_rate", max_digits=8, decimal_places=2, read_only=True)
    entry_operator_name = serializers.CharField(source="entry_operator.username", read_only=True, default="")
    exit_operator_name = serializers.CharField(source="exit_operator.username", read_only=True, default="")
    entry_operator_full_name = serializers.SerializerMethodField()
    exit_operator_full_name = serializers.SerializerMethodField()
    entry_operator_id_no = serializers.CharField(source="entry_operator.employee_id", read_only=True, default="")
    exit_operator_id_no = serializers.CharField(source="exit_operator.employee_id", read_only=True, default="")
    entry_operator_phone = serializers.CharField(source="entry_operator.phone_number", read_only=True, default="")
    exit_operator_phone = serializers.CharField(source="exit_operator.phone_number", read_only=True, default="")
    receipt_number = serializers.SerializerMethodField()

    class Meta:
        model = ParkingSession
        fields = (
            "id",
            "receipt_number",
            "plate_number",
            "vehicle_type",
            "slot_code",
            "zone_name",
            "hourly_rate",
            "entry_time",
            "exit_time",
            "duration_mins",
            "billed_hours",
            "amount_charged",
            "payment_mode",
            "status",
            "detected_plate",
            "manual_override",
            "entry_operator_name",
            "exit_operator_name",
            "entry_operator_full_name",
            "exit_operator_full_name",
            "entry_operator_id_no",
            "exit_operator_id_no",
            "entry_operator_phone",
            "exit_operator_phone",
        )

    def get_entry_operator_full_name(self, obj):
        return obj.entry_operator.full_name if obj.entry_operator else ""

    def get_exit_operator_full_name(self, obj):
        return obj.exit_operator.full_name if obj.exit_operator else ""

    def get_receipt_number(self, obj):
        return f"SP-{obj.id:05d}"


class EntryRequestSerializer(serializers.Serializer):
    plate_number = serializers.CharField(max_length=20)
    vehicle_type = serializers.ChoiceField(choices=("car", "bike"), default="car")
    owner_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    detected_plate = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    preferred_slot_code = serializers.CharField(max_length=16, required=False, allow_blank=True, default="")
    allocation_strategy = serializers.ChoiceField(
        choices=("nearest", "balanced"),
        required=False,
        default="nearest",
    )
    confidence = serializers.FloatField(required=False, default=0.0)
    processing_time_ms = serializers.IntegerField(required=False, default=0)
    ocr_engine = serializers.CharField(max_length=40, required=False, allow_blank=True, default="manual")
    bbox = serializers.DictField(required=False, default=dict)

    def validate_plate_number(self, value):
        cleaned = value.upper().replace(" ", "").strip()
        if len(cleaned) < 4:
            raise serializers.ValidationError("Plate number must be at least 4 characters.")
        return cleaned


class ExitRequestSerializer(serializers.Serializer):
    plate_number = serializers.CharField(max_length=20)
    payment_mode = serializers.ChoiceField(choices=("cash", "upi", "card"), required=False, default="upi")
    detected_plate = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    confidence = serializers.FloatField(required=False, default=0.0)
    processing_time_ms = serializers.IntegerField(required=False, default=0)
    ocr_engine = serializers.CharField(max_length=40, required=False, allow_blank=True, default="manual")

    def validate_plate_number(self, value):
        return value.upper().replace(" ", "").strip()
