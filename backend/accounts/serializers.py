from django.contrib.auth import get_user_model
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "full_name",
            "role",
            "employee_id",
            "phone_number",
            "shift",
            "is_active",
        )
        read_only_fields = ("id", "full_name")


class OperatorDetailSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    entries_handled = serializers.IntegerField(read_only=True, default=0)
    exits_handled = serializers.IntegerField(read_only=True, default=0)
    password = serializers.CharField(write_only=True, required=False, min_length=6)

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "full_name",
            "role",
            "employee_id",
            "phone_number",
            "shift",
            "is_active",
            "date_joined",
            "entries_handled",
            "exits_handled",
            "password",
        )
        read_only_fields = ("id", "full_name", "date_joined", "entries_handled", "exits_handled")

    def create(self, validated_data):
        password = validated_data.pop("password", "operator123")
        validated_data.setdefault("role", User.Role.OPERATOR)
        user = User.objects.create_user(password=password, **validated_data)
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if password:
            instance.set_password(password)
        instance.save()
        return instance


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)

    class Meta:
        model = User
        fields = ("username", "email", "password", "first_name", "last_name", "employee_id", "phone_number")

    def create(self, validated_data):
        return User.objects.create_user(
            username=validated_data["username"],
            email=validated_data.get("email", ""),
            password=validated_data["password"],
            first_name=validated_data.get("first_name", ""),
            last_name=validated_data.get("last_name", ""),
            employee_id=validated_data.get("employee_id", ""),
            phone_number=validated_data.get("phone_number", ""),
            role=User.Role.OPERATOR,
        )


class SmartParkTokenSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["username"] = user.username
        token["role"] = user.role
        return token

    def validate(self, attrs):
        data = super().validate(attrs)
        data["user"] = UserSerializer(self.user).data
        return data
