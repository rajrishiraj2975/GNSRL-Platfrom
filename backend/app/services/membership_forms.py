"""Membership application form storage and dynamic answer validation."""

import json
import re
from typing import Any

from fastapi import HTTPException
from pydantic import EmailStr, TypeAdapter, ValidationError

from ..models import MembershipFormSetting
from ..schemas import MembershipFormSettings


def standardize_membership_sections(sections: list[dict]) -> list[dict]:
    standardized = []
    for section in sections:
        normalized_section = dict(section)
        normalized_section["fields"] = []
        for field in section.get("fields", []):
            normalized_field = dict(field)
            label = re.sub(r"\bemail\b", "E-mail", str(field.get("label", "")), flags=re.IGNORECASE)
            normalized_field["label"] = re.sub(r"GNSRL designation", "GNSRL Designation", label, flags=re.IGNORECASE)
            normalized_section["fields"].append(normalized_field)
        standardized.append(normalized_section)
    return standardized


def membership_form_view(setting: MembershipFormSetting) -> MembershipFormSettings:
    return MembershipFormSettings(
        title=setting.title,
        introduction=setting.introduction,
        confirmation=setting.confirmation,
        submit_label=setting.submit_label,
        is_open=setting.is_open,
        sections=standardize_membership_sections(json.loads(setting.sections_json)),
    )


def normalize_membership_answers(
    supplied: dict[str, Any],
    form: MembershipFormSettings,
) -> list[dict[str, str]]:
    normalized: list[dict[str, str]] = []
    for section in form.sections:
        for field in section.fields:
            raw_value = supplied.get(field.id, "")
            if field.type == "checkbox":
                value = "Accepted" if raw_value in (True, "true", "Accepted", "on") else ""
            elif field.type == "multiselect":
                selections = raw_value if isinstance(raw_value, list) else [raw_value] if raw_value else []
                cleaned = [str(selection).strip() for selection in selections if str(selection).strip()]
                if any(selection not in field.options for selection in cleaned):
                    raise HTTPException(status_code=422, detail=f"{field.label} contains an invalid option")
                value = " | ".join(cleaned)
            else:
                value = str(raw_value).strip() if raw_value is not None else ""
                limit = 5000 if field.type == "textarea" else 500
                if len(value) > limit:
                    raise HTTPException(status_code=422, detail=f"{field.label} is too long")
            if field.required and not value:
                raise HTTPException(status_code=422, detail=f"{field.label} is required")
            if field.type in {"select", "radio"} and value and value not in field.options:
                raise HTTPException(status_code=422, detail=f"{field.label} is invalid")
            normalized.append({"key": field.id, "label": field.label, "value": value})

    values = {answer["key"]: answer["value"] for answer in normalized}
    full_name = values.get("full_name", "") or " ".join(
        value
        for value in (
            values.get("first_name", ""),
            values.get("middle_name", ""),
            values.get("last_name", ""),
        )
        if value
    )
    if len(full_name) < 2:
        raise HTTPException(status_code=422, detail="Full name is required")
    try:
        TypeAdapter(EmailStr).validate_python(values.get("email", ""))
    except ValidationError as error:
        raise HTTPException(status_code=422, detail="E-mail Address is invalid") from error
    normalized.append({"key": "_derived_full_name", "label": "Full name", "value": full_name})
    return normalized
