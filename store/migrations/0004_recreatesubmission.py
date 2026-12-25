
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('store', '0003_alter_order_payment_alter_order_status'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='RecreateSubmission',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('title', models.CharField(max_length=80)),
                ('description', models.CharField(max_length=500)),
                ('cans', models.PositiveSmallIntegerField()),
                ('image', models.BinaryField()),
                ('image_hash', models.CharField(editable=False, max_length=64, unique=True)),
                ('ai_consent', models.BooleanField(default=False)),
                ('gallery_consent', models.BooleanField(default=False)),
                ('status', models.CharField(choices=[('pending', 'Pending review'), ('approved', 'Approved'), ('rejected', 'Rejected')], default='pending', max_length=12)),
                ('creativity', models.PositiveSmallIntegerField(blank=True, null=True)),
                ('reuse', models.PositiveSmallIntegerField(blank=True, null=True)),
                ('design', models.PositiveSmallIntegerField(blank=True, null=True)),
                ('usefulness', models.PositiveSmallIntegerField(blank=True, null=True)),
                ('feedback', models.CharField(blank=True, max_length=500)),
                ('ai_result', models.JSONField(blank=True, default=dict)),
                ('coupon', models.CharField(blank=True, max_length=24, null=True, unique=True)),
                ('reward_percent', models.PositiveSmallIntegerField(default=0)),
                ('reward_cap', models.PositiveIntegerField(default=0)),
                ('free_can', models.BooleanField(default=False)),
                ('expires_at', models.DateTimeField(blank=True, null=True)),
                ('redeemed_at', models.DateTimeField(blank=True, null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('reviewed_at', models.DateTimeField(blank=True, null=True)),
                ('user', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='recreate_submissions', to=settings.AUTH_USER_MODEL)),
            ],
        ),
    ]
