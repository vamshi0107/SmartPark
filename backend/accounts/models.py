from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    class Role(models.TextChoices):
        ADMIN = "admin", "Admin"
        OPERATOR = "operator", "Gate Operator"

    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.OPERATOR,
    )
    class Shift(models.TextChoices):
        MORNING = "morning", "Morning (6 AM - 2 PM)"
        EVENING = "evening", "Evening (2 PM - 10 PM)"
        NIGHT = "night", "Night (10 PM - 6 AM)"

    employee_id = models.CharField(max_length=32, blank=True, default="")
    phone_number = models.CharField(max_length=20, blank=True, default="")
    shift = models.CharField(max_length=16, choices=Shift.choices, default=Shift.MORNING)

    @property
    def is_admin_role(self):
        return self.role == self.Role.ADMIN or self.is_superuser

    @property
    def full_name(self):
        name = f"{self.first_name} {self.last_name}".strip()
        return name or self.username

    def __str__(self):
        return f"{self.username} ({self.role})"
