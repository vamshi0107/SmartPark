from django.urls import path

from .views import OcrLogListView

urlpatterns = [
    path("", OcrLogListView.as_view(), name="ocr-log-list"),
]
