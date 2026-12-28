from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path


def health_check(request):
    return JsonResponse(
        {
            "status": "ok",
            "service": "SmartPark API",
            "database": "mysql" if settings.USE_MYSQL else "sqlite-dev",
            "mongo_configured": bool(settings.MONGO_URI),
        }
    )


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health_check, name="health-check"),
    path("api/auth/", include("accounts.urls")),
    path("api/", include("parking.urls")),
    path("api/anpr/", include("anpr.urls")),
    path("api/ocr-logs/", include("ocr_logs.urls")),
    path("api/analytics/", include("analytics.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
