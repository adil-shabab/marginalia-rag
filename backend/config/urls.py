from django.urls import include, path

urlpatterns = [
    path("api/", include("apps.core.urls")),
    path("api/auth/", include("apps.accounts.urls")),
    path("api/", include("apps.documents.urls")),
    path("api/chat/", include("apps.chat.urls")),
]
