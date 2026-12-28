from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from .service import run_anpr_scan


class AnprScanView(APIView):
    parser_classes = (MultiPartParser, FormParser)

    def post(self, request):
        image = request.FILES.get("image")
        if not image:
            return Response(
                {"detail": "Please upload a vehicle image under form field 'image'."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if image.size > 10 * 1024 * 1024:
            return Response(
                {"detail": "Image file too large (max 10 MB)."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        vehicle_type = request.data.get("vehicle_type", "auto")
        result = run_anpr_scan(image, vehicle_type=vehicle_type)
        return Response(result, status=status.HTTP_200_OK)
