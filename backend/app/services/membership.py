"""Membership ID formatting and end-date calculation."""

import calendar
from datetime import date

from ..models import MembershipIdSetting


def add_months(start_date: date, months: int) -> date:
    target_month = start_date.month - 1 + months
    year = start_date.year + target_month // 12
    month = target_month % 12 + 1
    day = min(start_date.day, calendar.monthrange(year, month)[1])
    return date(year, month, day)


def format_membership_id(setting: MembershipIdSetting, start_date: date) -> str:
    parts = [setting.prefix]
    if setting.include_year:
        year = str(start_date.year)
        parts.append(year[-2:] if setting.year_digits == 2 else year)
    parts.append(str(setting.next_number).zfill(setting.digits))
    return setting.separator.join(part for part in parts if part)
