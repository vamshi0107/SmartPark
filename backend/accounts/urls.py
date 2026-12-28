from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    AdminEmployeeShiftsView,
    LoginView,
    MeView,
    OperatorDetailUpdateView,
    OperatorListCreateView,
    RegisterView,
)

urlpatterns = [
    path("login/", LoginView.as_view(), name="auth-login"),
    path("register/", RegisterView.as_view(), name="auth-register"),
    path("refresh/", TokenRefreshView.as_view(), name="auth-refresh"),
    path("me/", MeView.as_view(), name="auth-me"),
    path("operators/", OperatorListCreateView.as_view(), name="operator-list-create"),
    path("operators/shifts/", AdminEmployeeShiftsView.as_view(), name="operator-shifts"),
    path("operators/<int:pk>/", OperatorDetailUpdateView.as_view(), name="operator-detail-update"),
]
