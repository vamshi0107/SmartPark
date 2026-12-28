from django.urls import path

from .views import (
    MyShiftSummaryView,
    ReceiptListView,
    RecommendedSlotView,
    SessionListView,
    SlotListView,
    VehicleEntryView,
    VehicleExitView,
    ZoneListCreateView,
)

urlpatterns = [
    path("zones/", ZoneListCreateView.as_view(), name="zone-list"),
    path("slots/", SlotListView.as_view(), name="slot-list"),
    path("slots/recommend/", RecommendedSlotView.as_view(), name="slot-recommend"),
    path("sessions/", SessionListView.as_view(), name="session-list"),
    path("sessions/entry/", VehicleEntryView.as_view(), name="session-entry"),
    path("sessions/exit/", VehicleExitView.as_view(), name="session-exit"),
    path("sessions/my-shift/", MyShiftSummaryView.as_view(), name="session-my-shift"),
    path("receipts/", ReceiptListView.as_view(), name="receipt-list"),
]
