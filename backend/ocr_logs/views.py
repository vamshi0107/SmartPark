from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminRole
from .mongo import compute_ocr_stats, fetch_ocr_events


class OcrLogListView(APIView):
    permission_classes = (IsAdminRole,)

    def get(self, request):
        try:
            limit = min(200, max(1, int(request.query_params.get("limit", 50))))
        except ValueError:
            limit = 50
        storage, events = fetch_ocr_events(limit=limit)
        stats = compute_ocr_stats()
        return Response(
            {
                "storage": storage,
                "stats": stats,
                "events": events,
            }
        )
