from django.conf import settings
from django.contrib import admin
from django.urls import path
from store import views, recreate

urlpatterns = [
    path("", views.index),
    path("styles.css", views.frontend_file, {"filename": "styles.css"}),
    path("script.js", views.frontend_file, {"filename": "script.js"}),
    path("catalog.js", views.frontend_file, {"filename": "catalog.js"}),
    path("assets/<str:filename>", views.asset),
    path("api/session/", views.session),
    path("api/register/", views.register),
    path("api/login/", views.login_view),
    path("api/logout/", views.logout_view),
    path("api/orders/", views.orders),
    path("api/profile/", views.save_profile),
    path("api/otp/request/", views.request_otp),
    path("api/otp/verify/", views.verify_otp),
    path("api/checkout/", views.checkout),
    path("api/recreate/", recreate.dashboard),
    path("api/recreate/submit/", recreate.submit),
    path("api/recreate/photo/<int:pk>/", recreate.photo),
    path("admin/", admin.site.urls),
]
