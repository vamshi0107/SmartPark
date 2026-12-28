from django.contrib import admin

from .models import ParkingSession, ParkingSlot, ParkingZone, Vehicle


@admin.register(ParkingZone)
class ParkingZoneAdmin(admin.ModelAdmin):
    list_display = ("name", "vehicle_type", "hourly_rate")


@admin.register(ParkingSlot)
class ParkingSlotAdmin(admin.ModelAdmin):
    list_display = ("slot_code", "zone", "vehicle_type", "is_occupied")
    list_filter = ("zone", "vehicle_type", "is_occupied")


@admin.register(Vehicle)
class VehicleAdmin(admin.ModelAdmin):
    list_display = ("plate_number", "vehicle_type", "owner_name", "created_at")
    search_fields = ("plate_number",)


@admin.register(ParkingSession)
class ParkingSessionAdmin(admin.ModelAdmin):
    list_display = ("id", "vehicle", "slot", "entry_time", "exit_time", "amount_charged", "status")
    list_filter = ("status", "manual_override")
    search_fields = ("vehicle__plate_number", "slot__slot_code")
