from django.urls import path

from .views import AnprScanView

urlpatterns = [
    path("scan/", AnprScanView.as_view(), name="anpr-scan"),
]
