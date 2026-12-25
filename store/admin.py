from django.contrib import admin, messages
from django import forms
from django.utils.html import format_html
from django.db import transaction
from django.contrib.auth import get_user_model
from .recreate import SCORES, ai_review, decide
from .models import Order, CustomerProfile, RecreateSubmission

@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ("order_id", "user", "total", "payment", "status", "created_at")
    list_filter = ("payment", "status", "created_at")
    search_fields = ("order_id", "user__username")
    readonly_fields = ("order_id", "user", "recipient", "phone", "address", "city", "state", "pin", "landmark", "items", "subtotal", "shipping", "coupon", "discount", "total", "payment", "status", "created_at")

    actions = ["mark_delivered"]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    @admin.action(description="Mark selected orders as delivered (only after delivery)")
    def mark_delivered(self, request, queryset):
        count = 0
        for order in queryset.filter(status="order_saved"):
            with transaction.atomic():
                get_user_model().objects.select_for_update().get(pk=order.user_id)
                count += Order.objects.filter(pk=order.pk, status="order_saved").update(status="delivered")
        self.message_user(request, f"{count} order(s) marked delivered. Their cans now qualify for ReCreate.", messages.SUCCESS)

@admin.register(CustomerProfile)
class CustomerProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "name", "city", "state")
    search_fields = ("user__username", "name")

class RecreateReviewForm(forms.ModelForm):
    creativity = forms.IntegerField(min_value=0, max_value=40, required=False)
    reuse = forms.IntegerField(min_value=0, max_value=30, required=False)
    design = forms.IntegerField(min_value=0, max_value=20, required=False)
    usefulness = forms.IntegerField(min_value=0, max_value=10, required=False)

    class Meta:
        model = RecreateSubmission
        fields = "__all__"

@admin.register(RecreateSubmission)
class RecreateAdmin(admin.ModelAdmin):
    form = RecreateReviewForm
    list_display = ("title", "user", "cans", "status", "score", "coupon", "created_at")
    list_filter = ("status", "gallery_consent", "created_at")
    search_fields = ("title", "user__username", "coupon")
    actions = ["analyze_ai", "approve_creations", "reject_creations"]
    readonly_fields = ("user", "title", "description", "cans", "preview", "ai_consent", "gallery_consent", "status", "score", "ai_result", "coupon", "reward_percent", "reward_cap", "free_can", "expires_at", "redeemed_at", "created_at", "reviewed_at")
    fields = ("user", "title", "description", "cans", "preview", "ai_consent", "gallery_consent", "status", "ai_result", "creativity", "reuse", "design", "usefulness", "score", "feedback", "coupon", "reward_percent", "reward_cap", "free_can", "expires_at", "redeemed_at", "created_at", "reviewed_at")

    def get_queryset(self, request):
        return super().get_queryset(request).defer("image")

    @admin.display(description="Submitted photo")
    def preview(self, obj):
        return format_html('<a href="/api/recreate/photo/{}/" target="_blank" rel="noopener"><img src="/api/recreate/photo/{}/" style="max-width:400px;max-height:320px" alt="Submitted craft"></a>', obj.pk, obj.pk)

    def get_readonly_fields(self, request, obj=None):
        fields = self.readonly_fields
        if obj and obj.status != "pending":
            fields += ("creativity", "reuse", "design", "usefulness", "feedback")
        return fields

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    @admin.action(description="Request advisory AI scores (customer consent required)")
    def analyze_ai(self, request, queryset):
        for s in list(queryset.filter(status="pending").order_by("pk")[:5]):
            try:
                result = ai_review(s)
                updates = {key: result[key] for key in SCORES}
                updates.update({"feedback": result["feedback"], "ai_result": result})
                RecreateSubmission.objects.filter(pk=s.pk, status="pending", ai_result={}).update(**updates)
                self.message_user(request, f"{s.title}: advisory scores saved. Inspect the photo and adjust before approving.", messages.SUCCESS)
            except ValueError as exc:
                self.message_user(request, f"{s.title}: {exc}", messages.WARNING)

    @admin.action(description="Approve reviewed creations and issue eligible rewards")
    def approve_creations(self, request, queryset):
        self.review(request, queryset, True)

    @admin.action(description="Reject reviewed creations and release reserved cans")
    def reject_creations(self, request, queryset):
        self.review(request, queryset, False)

    def review(self, request, queryset, approve):
        for pk in queryset.values_list("pk", flat=True):
            try:
                s = decide(pk, approve)
                self.message_user(request, f"{s.title}: {s.status}. " + (f"Coupon: {s.coupon}" if s.coupon else "No coupon issued."), messages.SUCCESS)
            except ValueError as exc:
                self.message_user(request, str(exc), messages.WARNING)
