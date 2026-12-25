from django.conf import settings
from django.db import models

class CustomerProfile(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="daypack_profile")
    name = models.CharField(max_length=80, blank=True)
    phone = models.CharField(max_length=10, blank=True)
    address = models.CharField(max_length=250, blank=True)
    city = models.CharField(max_length=80, blank=True)
    state = models.CharField(max_length=80, blank=True)
    pin = models.CharField(max_length=6, blank=True)
    landmark = models.CharField(max_length=120, blank=True)

    def __str__(self):
        return self.user.get_username()

class Order(models.Model):
    order_id = models.CharField(max_length=24, unique=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="daypack_orders")
    recipient = models.CharField(max_length=80)
    phone = models.CharField(max_length=10, blank=True)
    address = models.CharField(max_length=250, blank=True)
    state = models.CharField(max_length=80, blank=True)
    landmark = models.CharField(max_length=120, blank=True)
    city = models.CharField(max_length=80)
    pin = models.CharField(max_length=6)
    items = models.JSONField(default=list)
    subtotal = models.PositiveIntegerField()
    shipping = models.PositiveIntegerField()
    coupon = models.CharField(max_length=24, blank=True)
    discount = models.PositiveIntegerField(default=0)
    total = models.PositiveIntegerField()
    payment = models.CharField(max_length=8, choices=[("paytm", "Paytm / UPI"), ("cod", "Cash on delivery")])
    status = models.CharField(max_length=30, default="order_saved")
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.order_id

class RecreateSubmission(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="recreate_submissions")
    title = models.CharField(max_length=80)
    description = models.CharField(max_length=500)
    cans = models.PositiveSmallIntegerField()
    image = models.BinaryField(editable=False)
    image_hash = models.CharField(max_length=64, unique=True, editable=False)
    ai_consent = models.BooleanField(default=False)
    gallery_consent = models.BooleanField(default=False)
    status = models.CharField(max_length=12, choices=[("pending", "Pending review"), ("approved", "Approved"), ("rejected", "Rejected")], default="pending")
    creativity = models.PositiveSmallIntegerField(null=True, blank=True)
    reuse = models.PositiveSmallIntegerField(null=True, blank=True)
    design = models.PositiveSmallIntegerField(null=True, blank=True)
    usefulness = models.PositiveSmallIntegerField(null=True, blank=True)
    feedback = models.CharField(max_length=500, blank=True)
    ai_result = models.JSONField(default=dict, blank=True)
    coupon = models.CharField(max_length=24, unique=True, null=True, blank=True)
    reward_percent = models.PositiveSmallIntegerField(default=0)
    reward_cap = models.PositiveIntegerField(default=0)
    free_can = models.BooleanField(default=False)
    expires_at = models.DateTimeField(null=True, blank=True)
    redeemed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)

    @property
    def score(self):
        scores = (self.creativity, self.reuse, self.design, self.usefulness)
        return sum(scores) if all(value is not None for value in scores) else None

    def __str__(self):
        return self.title
