from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    fieldsets = BaseUserAdmin.fieldsets + (
        ("SmartPark Details", {"fields": ("role", "employee_id", "phone_number")}),
    )
    list_display = ("username", "employee_id", "phone_number", "email", "role", "is_staff", "is_active")
    list_filter = ("role", "is_staff")
