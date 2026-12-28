from datetime import datetime
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db.models import Count, Sum
from django.utils import timezone
from rest_framework import generics, permissions
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView

from parking.models import ParkingSession

from .permissions import IsAdminRole
from .serializers import (
    OperatorDetailSerializer,
    RegisterSerializer,
    SmartParkTokenSerializer,
    UserSerializer,
)

User = get_user_model()


class LoginView(TokenObtainPairView):
    permission_classes = (permissions.AllowAny,)
    serializer_class = SmartParkTokenSerializer


class RegisterView(generics.CreateAPIView):
    permission_classes = (permissions.AllowAny,)
    serializer_class = RegisterSerializer


class MeView(APIView):
    permission_classes = (permissions.IsAuthenticated,)

    def get(self, request):
        return Response(UserSerializer(request.user).data)


class OperatorListCreateView(generics.ListCreateAPIView):
    """Admin-only directory of Gate Operators with activity counts."""

    permission_classes = (IsAdminRole,)
    serializer_class = OperatorDetailSerializer
    pagination_class = None

    def get_queryset(self):
        return (
            User.objects.filter(role=User.Role.OPERATOR)
            .annotate(
                entries_handled=Count("entry_sessions", distinct=True),
                exits_handled=Count("exit_sessions", distinct=True),
            )
            .order_by("employee_id", "username")
        )


class OperatorDetailUpdateView(generics.RetrieveUpdateAPIView):
    """Admin-only update endpoint for gate operator name, ID number, phone, or active status."""

    permission_classes = (IsAdminRole,)
    serializer_class = OperatorDetailSerializer

    def get_queryset(self):
        return User.objects.filter(role=User.Role.OPERATOR).annotate(
            entries_handled=Count("entry_sessions", distinct=True),
            exits_handled=Count("exit_sessions", distinct=True),
        )


class AdminEmployeeShiftsView(APIView):
    """Admin-only shift reconciliation report across all gate operators for a given date."""

    permission_classes = (IsAdminRole,)

    def get(self, request):
        date_str = request.query_params.get("date", "").strip()
        now = timezone.localtime(timezone.now())
        if date_str:
            try:
                parsed = datetime.strptime(date_str, "%Y-%m-%d").date()
            except ValueError:
                return Response({"detail": "Invalid date format. Use YYYY-MM-DD."}, status=400)
        else:
            parsed = now.date()

        tz = timezone.get_current_timezone()
        day_start = timezone.make_aware(datetime.combine(parsed, datetime.min.time()), tz)
        day_end = timezone.make_aware(datetime.combine(parsed, datetime.max.time()), tz)

        operators = User.objects.filter(role=User.Role.OPERATOR).order_by("employee_id", "username")
        rows = []
        totals = {
            "entries": 0,
            "exits": 0,
            "overrides": 0,
            "cash": Decimal("0.00"),
            "upi": Decimal("0.00"),
            "card": Decimal("0.00"),
            "collected": Decimal("0.00"),
        }

        for op in operators:
            entries_qs = ParkingSession.objects.filter(
                entry_operator=op,
                entry_time__range=(day_start, day_end),
            )
            exits_qs = ParkingSession.objects.filter(
                exit_operator=op,
                status=ParkingSession.Status.COMPLETED,
                exit_time__range=(day_start, day_end),
            )
            entries_count = entries_qs.count()
            exits_count = exits_qs.count()
            overrides_count = entries_qs.filter(manual_override=True).count()
            cash_amt = exits_qs.filter(payment_mode="cash").aggregate(t=Sum("amount_charged"))["t"] or Decimal("0.00")
            upi_amt = exits_qs.filter(payment_mode="upi").aggregate(t=Sum("amount_charged"))["t"] or Decimal("0.00")
            card_amt = exits_qs.filter(payment_mode="card").aggregate(t=Sum("amount_charged"))["t"] or Decimal("0.00")
            total_amt = cash_amt + upi_amt + card_amt

            totals["entries"] += entries_count
            totals["exits"] += exits_count
            totals["overrides"] += overrides_count
            totals["cash"] += cash_amt
            totals["upi"] += upi_amt
            totals["card"] += card_amt
            totals["collected"] += total_amt

            rows.append(
                {
                    "id": op.id,
                    "username": op.username,
                    "full_name": op.full_name,
                    "employee_id": op.employee_id,
                    "phone_number": op.phone_number,
                    "shift": op.shift,
                    "shift_label": op.get_shift_display(),
                    "is_active": op.is_active,
                    "entries_count": entries_count,
                    "exits_count": exits_count,
                    "overrides_count": overrides_count,
                    "payment_breakdown": {
                        "cash": float(cash_amt),
                        "upi": float(upi_amt),
                        "card": float(card_amt),
                    },
                    "total_collected": float(total_amt),
                }
            )

        return Response(
            {
                "date": parsed.isoformat(),
                "totals": {
                    "entries": totals["entries"],
                    "exits": totals["exits"],
                    "overrides": totals["overrides"],
                    "payment_breakdown": {
                        "cash": float(totals["cash"]),
                        "upi": float(totals["upi"]),
                        "card": float(totals["card"]),
                    },
                    "total_collected": float(totals["collected"]),
                },
                "shifts": rows,
            }
        )
