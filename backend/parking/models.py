import math
from decimal import Decimal

from django.conf import settings
from django.db import models
from django.utils import timezone


class ParkingZone(models.Model):
    name = models.CharField(max_length=60, unique=True)
    vehicle_type = models.CharField(
        max_length=10,
        choices=(("car", "Car"), ("bike", "Bike")),
        default="car",
    )
    hourly_rate = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("40.00"))
    description = models.CharField(max_length=160, blank=True)

    class Meta:
        ordering = ("name",)

    def __str__(self):
        return f"{self.name} ({self.vehicle_type}, ₹{self.hourly_rate}/hr)"


class ParkingSlot(models.Model):
    zone = models.ForeignKey(ParkingZone, on_delete=models.CASCADE, related_name="slots")
    slot_code = models.CharField(max_length=16, unique=True)
    vehicle_type = models.CharField(
        max_length=10,
        choices=(("car", "Car"), ("bike", "Bike")),
        default="car",
    )
    is_occupied = models.BooleanField(default=False, db_index=True)
    distance_from_gate = models.PositiveIntegerField(
        default=10,
        help_text="Walking/driving distance in meters from the main entry gate.",
    )

    class Meta:
        ordering = ("distance_from_gate", "slot_code")

    def __str__(self):
        state = "Occupied" if self.is_occupied else "Free"
        return f"{self.slot_code} - {state}"


class Vehicle(models.Model):
    plate_number = models.CharField(max_length=20, unique=True, db_index=True)
    vehicle_type = models.CharField(
        max_length=10,
        choices=(("car", "Car"), ("bike", "Bike")),
        default="car",
    )
    owner_name = models.CharField(max_length=100, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at",)

    def save(self, *args, **kwargs):
        self.plate_number = self.plate_number.upper().replace(" ", "").strip()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.plate_number


class ParkingSession(models.Model):
    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        COMPLETED = "completed", "Completed"

    class PaymentMode(models.TextChoices):
        CASH = "cash", "Cash"
        UPI = "upi", "UPI"
        CARD = "card", "Card"

    vehicle = models.ForeignKey(Vehicle, on_delete=models.CASCADE, related_name="sessions")
    slot = models.ForeignKey(ParkingSlot, on_delete=models.PROTECT, related_name="sessions")
    entry_time = models.DateTimeField(default=timezone.now, db_index=True)
    exit_time = models.DateTimeField(null=True, blank=True)
    duration_mins = models.PositiveIntegerField(null=True, blank=True)
    billed_hours = models.PositiveIntegerField(null=True, blank=True)
    amount_charged = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    payment_mode = models.CharField(
        max_length=12,
        choices=PaymentMode.choices,
        default=PaymentMode.UPI,
    )
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.ACTIVE, db_index=True)
    entry_operator = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="entry_sessions",
    )
    exit_operator = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="exit_sessions",
    )
    detected_plate = models.CharField(max_length=20, blank=True)
    manual_override = models.BooleanField(default=False)

    class Meta:
        ordering = ("-entry_time",)

    def compute_fee(self, at_time=None):
        """Server-side billing: rounds up to whole hours, minimum 1 hour."""
        end = at_time or timezone.now()
        elapsed_seconds = max(60, (end - self.entry_time).total_seconds())
        duration_mins = int(math.ceil(elapsed_seconds / 60))
        billed_hours = max(1, int(math.ceil(duration_mins / 60)))
        amount = (self.slot.zone.hourly_rate * Decimal(billed_hours)).quantize(Decimal("0.01"))
        return end, duration_mins, billed_hours, amount

    def __str__(self):
        return f"#{self.pk} {self.vehicle.plate_number} @ {self.slot.slot_code} ({self.status})"
