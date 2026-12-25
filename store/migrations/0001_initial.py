
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='Order',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('order_id', models.CharField(max_length=24, unique=True)),
                ('recipient', models.CharField(max_length=80)),
                ('city', models.CharField(max_length=80)),
                ('pin', models.CharField(max_length=6)),
                ('items', models.JSONField(default=list)),
                ('subtotal', models.PositiveIntegerField()),
                ('shipping', models.PositiveIntegerField()),
                ('total', models.PositiveIntegerField()),
                ('payment', models.CharField(choices=[('paytm', 'Paytm / UPI demo'), ('cod', 'Cash on delivery demo')], max_length=8)),
                ('status', models.CharField(default='demo_confirmed', max_length=30)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('user', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='daypack_orders', to=settings.AUTH_USER_MODEL)),
            ],
        ),
    ]
