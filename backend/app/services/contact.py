"""Managed Join page contact settings and area options."""

import json

from ..models import ContactSetting
from ..schemas import ContactPayload


def contact_settings_view(setting: ContactSetting) -> ContactPayload:
    try:
        options = json.loads(setting.interest_options_json)
    except (TypeError, ValueError):
        options = []
    return ContactPayload.model_validate(
        {
            "address": setting.address,
            "mobile": setting.mobile,
            "email": setting.email,
            "partnership_email": setting.partnership_email,
            "membership_email": setting.membership_email,
            "response_note": setting.response_note,
            "interest_options": options,
            "show_address": setting.show_address,
            "show_mobile": setting.show_mobile,
            "show_email": setting.show_email,
        }
    )


def enabled_interest_labels(setting: ContactSetting) -> set[str]:
    return {option.label for option in contact_settings_view(setting).interest_options if option.is_enabled}
