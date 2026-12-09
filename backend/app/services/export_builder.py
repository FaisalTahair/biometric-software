"""Build real export artifacts for the prescribed Module 5 templates.

The builder intentionally keeps the file output dependency-free: CSV, JSON and
XML are produced with the standard library and XLSX is a minimal, valid
SpreadsheetML package written with :mod:`zipfile`.  Every row is derived from the
live ledger so the downloaded file matches the console preview and the audit
trail records exactly what was requested.
"""

from __future__ import annotations

import csv
import io
import json
import zipfile
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Any, Iterable
from xml.sax.saxutils import escape

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.enums import ExportFormat, ExportTimeMode, ExportTimeZone
from app.db.models import AttendanceLog, AuditLog
from app.services.serializers import as_utc, iso_z, value_of

IST = timezone(timedelta(hours=5, minutes=30))

_PRESETS: dict[str, dict[str, Any]] = {
    "attendance_register": {
        "name": "Attendance register",
        "columns": [
            "Employee code",
            "Employee name",
            "Department",
            "Terminal",
            "Punch type",
            "Shift",
            "Business date",
            "Punch time",
            "Verification",
            "Audit ref",
        ],
    },
    "payroll_input": {
        "name": "Payroll input",
        "columns": [
            "Employee code",
            "Employee name",
            "Department",
            "Business date",
            "Shift",
            "First IN",
            "Last OUT",
            "Worked hours",
            "Late flag",
            "Overtime hours",
        ],
    },
    "erp_punch_feed": {
        "name": "ERP punch feed",
        "columns": [
            "Employee code",
            "Punch type",
            "Terminal",
            "Punch time (UTC)",
            "Business date",
            "Shift",
            "Verification",
            "Device event id",
        ],
    },
    "statutory_audit": {
        "name": "Statutory audit extract",
        "columns": [
            "Audit ref",
            "Timestamp UTC",
            "Actor name",
            "Operator id",
            "Actor role",
            "Module",
            "Action",
            "Outcome",
            "Target resource",
            "Reason",
            "Checksum",
        ],
    },
}

_MAPPINGS: dict[str, dict[str, Any]] = {
    "gem_default": {
        "id": "gem_default",
        "label": "GEM baseline layout",
        "rulesId": "gem-default",
        "delimiter": ",",
        "headerCase": "title",
    },
    "payroll_v1.4": {
        "id": "payroll_v1.4",
        "label": "Payroll mapping v1.4",
        "rulesId": "payroll-v1-4",
        "delimiter": ",",
        "headerCase": "snake",
    },
    "erp_v2": {
        "id": "erp_v2",
        "label": "ERP punch feed v2",
        "rulesId": "erp-v2",
        "delimiter": "|",
        "headerCase": "upper",
    },
}


@dataclass(slots=True)
class ExportBuild:
    content: bytes
    record_count: int
    file_name: str
    column_mapping: dict[str, Any]
    scope_summary: str


def preset_name(preset_id: str) -> str:
    preset = _PRESETS.get(preset_id)
    return preset["name"] if preset else preset_id.replace("_", " ").title()


def resolve_mapping(mapping_id: str | None) -> dict[str, Any]:
    if mapping_id and mapping_id in _MAPPINGS:
        return dict(_MAPPINGS[mapping_id])
    return dict(_MAPPINGS["gem_default"])


def _zone(time_zone: ExportTimeZone) -> timezone:
    return IST if time_zone == ExportTimeZone.IST else timezone.utc


def _punch_time(
    log: AttendanceLog, time_mode: ExportTimeMode, time_zone: ExportTimeZone
) -> str:
    moment = (
        log.raw_occurred_at_utc
        if time_mode == ExportTimeMode.RAW and log.raw_occurred_at_utc
        else log.occurred_at_utc
    )
    value = as_utc(moment)
    if value is None:
        return ""
    return value.astimezone(_zone(time_zone)).strftime("%Y-%m-%d %H:%M:%S")


def _verification(log: AttendanceLog) -> str:
    if log.resolution_action is not None:
        return "manual_override"
    return value_of(log.status)


def _attendance_logs(
    session: Session,
    *,
    from_date: date | None,
    to_date: date | None,
    shift: str | None,
    department: str | None,
    terminal_id: str | None,
) -> list[AttendanceLog]:
    stmt = select(AttendanceLog).options(joinedload(AttendanceLog.device))
    if from_date is not None:
        stmt = stmt.where(AttendanceLog.business_date >= from_date)
    if to_date is not None:
        stmt = stmt.where(AttendanceLog.business_date <= to_date)
    if shift:
        stmt = stmt.where(AttendanceLog.shift == shift)
    if department:
        stmt = stmt.where(AttendanceLog.department == department)
    if terminal_id:
        stmt = stmt.where(AttendanceLog.device_id == terminal_id)
    stmt = stmt.order_by(
        AttendanceLog.business_date.asc(),
        AttendanceLog.employee_code.asc(),
        AttendanceLog.occurred_at_utc.asc(),
    )
    return list(session.scalars(stmt).all())


def _register_rows(
    logs: list[AttendanceLog],
    time_mode: ExportTimeMode,
    time_zone: ExportTimeZone,
) -> list[list[str]]:
    return [
        [
            log.employee_code,
            log.employee_name,
            log.department,
            log.device_id,
            value_of(log.punch_type),
            value_of(log.shift),
            log.business_date.isoformat(),
            _punch_time(log, time_mode, time_zone),
            _verification(log),
            log.audit_ref or log.punch_id,
        ]
        for log in logs
    ]


def _payroll_rows(
    logs: list[AttendanceLog],
    time_mode: ExportTimeMode,
    time_zone: ExportTimeZone,
) -> list[list[str]]:
    groups: dict[tuple[str, date], list[AttendanceLog]] = {}
    for log in logs:
        groups.setdefault((log.employee_code, log.business_date), []).append(log)

    rows: list[list[str]] = []
    for (_, _), entries in sorted(groups.items()):
        entries.sort(key=lambda item: as_utc(item.occurred_at_utc) or datetime.min)
        first = entries[0]
        last = entries[-1]
        first_at = as_utc(first.occurred_at_utc)
        last_at = as_utc(last.occurred_at_utc)
        hours = 0.0
        if first_at and last_at and last_at > first_at:
            hours = (last_at - first_at).total_seconds() / 3600
        local_first = first_at.astimezone(_zone(time_zone)) if first_at else None
        late = "YES" if local_first and (local_first.hour, local_first.minute) > (9, 15) else "NO"
        overtime = max(0.0, round(hours - 8.0, 2)) if hours > 0 else 0.0
        rows.append(
            [
                first.employee_code,
                first.employee_name,
                first.department,
                first.business_date.isoformat(),
                value_of(first.shift),
                _punch_time(first, time_mode, time_zone),
                _punch_time(last, time_mode, time_zone),
                f"{hours:.2f}",
                late,
                f"{overtime:.2f}",
            ]
        )
    return rows


def _erp_rows(
    logs: list[AttendanceLog],
    time_mode: ExportTimeMode,
    time_zone: ExportTimeZone,
) -> list[list[str]]:
    return [
        [
            log.employee_code,
            value_of(log.punch_type),
            log.device_id,
            _punch_time(log, time_mode, ExportTimeZone.UTC),
            log.business_date.isoformat(),
            value_of(log.shift),
            _verification(log),
            log.device_event_id,
        ]
        for log in logs
    ]


def _audit_rows(
    session: Session,
    *,
    from_date: date | None,
    to_date: date | None,
) -> list[list[str]]:
    stmt = select(AuditLog).order_by(AuditLog.timestamp_utc.asc())
    if from_date is not None:
        stmt = stmt.where(AuditLog.timestamp_utc >= datetime.combine(from_date, datetime.min.time(), IST))
    if to_date is not None:
        stmt = stmt.where(
            AuditLog.timestamp_utc
            < datetime.combine(to_date + timedelta(days=1), datetime.min.time(), IST)
        )
    rows = session.scalars(stmt).all()
    return [
        [
            row.audit_ref,
            iso_z(row.timestamp_utc) or "",
            row.actor_name,
            row.actor_operator_id,
            row.actor_role,
            value_of(row.module),
            row.action,
            value_of(row.outcome),
            row.target_resource,
            row.reason or "",
            row.checksum,
        ]
        for row in rows
    ]


def _scope_summary(
    *,
    from_date: date | None,
    to_date: date | None,
    shift: str | None,
    department: str | None,
    terminal_id: str | None,
) -> str:
    if from_date and to_date:
        date_part = f"{from_date:%d %b}–{to_date:%d %b}"
    elif from_date:
        date_part = f"From {from_date:%d %b}"
    elif to_date:
        date_part = f"Until {to_date:%d %b}"
    else:
        date_part = "All dates"
    return " · ".join(
        [
            date_part,
            f"Shift {shift}" if shift else "All shifts",
            department or "All departments",
            terminal_id or "All terminals",
        ]
    )


def _column_letter(index: int) -> str:
    letters = ""
    while index > 0:
        index, remainder = divmod(index - 1, 26)
        letters = chr(65 + remainder) + letters
    return letters


def _xlsx_bytes(headers: list[str], rows: list[list[str]]) -> bytes:
    """Write a minimal but valid XLSX workbook using inline strings."""

    def cell(column: int, row_number: int, value: str) -> str:
        reference = f"{_column_letter(column)}{row_number}"
        return (
            f'<c r="{reference}" t="inlineStr"><is><t xml:space="preserve">'
            f"{escape(value)}</t></is></c>"
        )

    sheet_rows = []
    all_rows = [headers, *rows]
    for row_index, row in enumerate(all_rows, start=1):
        cells = "".join(cell(col, row_index, str(value)) for col, value in enumerate(row, start=1))
        sheet_rows.append(f'<row r="{row_index}">{cells}</row>')
    sheet = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        f"<sheetData>{''.join(sheet_rows)}</sheetData></worksheet>"
    )
    content_types = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
        "</Types>"
    )
    root_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
        "</Relationships>"
    )
    workbook = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        '<sheets><sheet name="Export" sheetId="1" r:id="rId1"/></sheets></workbook>'
    )
    workbook_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
        "</Relationships>"
    )

    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", content_types)
        archive.writestr("_rels/.rels", root_rels)
        archive.writestr("xl/workbook.xml", workbook)
        archive.writestr("xl/_rels/workbook.xml.rels", workbook_rels)
        archive.writestr("xl/worksheets/sheet1.xml", sheet)
    return buffer.getvalue()


def _render(
    fmt: ExportFormat,
    headers: list[str],
    rows: list[list[str]],
    *,
    delimiter: str,
    preset_id: str,
    now: datetime,
) -> bytes:
    if fmt == ExportFormat.CSV:
        buffer = io.StringIO(newline="")
        writer = csv.writer(buffer, delimiter=delimiter or ",")
        writer.writerow(headers)
        writer.writerows(rows)
        return buffer.getvalue().encode("utf-8")
    if fmt == ExportFormat.JSON:
        payload = {
            "presetId": preset_id,
            "generatedAtUtc": iso_z(now),
            "columns": headers,
            "rows": [dict(zip(headers, row)) for row in rows],
        }
        return json.dumps(payload, indent=2, ensure_ascii=False).encode("utf-8")
    if fmt == ExportFormat.XML:
        parts = ['<?xml version="1.0" encoding="UTF-8"?>', f'<export preset="{escape(preset_id)}">']
        for row in rows:
            parts.append("  <row>")
            for header, value in zip(headers, row):
                parts.append(f'    <field name="{escape(header)}">{escape(str(value))}</field>')
            parts.append("  </row>")
        parts.append("</export>")
        return "\n".join(parts).encode("utf-8")
    return _xlsx_bytes(headers, rows)


def build_export(
    session: Session,
    *,
    preset_id: str,
    fmt: ExportFormat,
    time_mode: ExportTimeMode,
    time_zone: ExportTimeZone,
    from_date: date | None,
    to_date: date | None,
    shift: str | None,
    department: str | None,
    terminal_id: str | None,
    column_mapping_id: str | None = None,
    now: datetime | None = None,
) -> ExportBuild:
    if preset_id not in _PRESETS:
        raise ValueError(f"Unknown export preset: {preset_id!r}")

    moment = as_utc(now or datetime.now(timezone.utc))
    preset = _PRESETS[preset_id]
    headers = list(preset["columns"])
    mapping = resolve_mapping(column_mapping_id)

    if preset_id == "statutory_audit":
        rows = _audit_rows(session, from_date=from_date, to_date=to_date)
    else:
        logs = _attendance_logs(
            session,
            from_date=from_date,
            to_date=to_date,
            shift=shift,
            department=department,
            terminal_id=terminal_id,
        )
        if preset_id == "payroll_input":
            rows = _payroll_rows(logs, time_mode, time_zone)
        elif preset_id == "erp_punch_feed":
            rows = _erp_rows(logs, time_mode, time_zone)
        else:
            rows = _register_rows(logs, time_mode, time_zone)

    content = _render(
        fmt,
        headers,
        rows,
        delimiter=str(mapping.get("delimiter") or ","),
        preset_id=preset_id,
        now=moment,
    )
    date_stamp = f"{moment:%Y%m%d}"
    time_stamp = "raw" if time_mode == ExportTimeMode.RAW else "ntp"
    zone_stamp = "utc" if time_zone == ExportTimeZone.UTC else "ist"
    file_name = f"{preset_id}_{date_stamp}_{time_stamp}_{zone_stamp}.{value_of(fmt)}"
    return ExportBuild(
        content=content,
        record_count=len(rows),
        file_name=file_name,
        column_mapping=mapping,
        scope_summary=_scope_summary(
            from_date=from_date,
            to_date=to_date,
            shift=shift,
            department=department,
            terminal_id=terminal_id,
        ),
    )


def iter_headers(preset_id: str) -> Iterable[str]:
    preset = _PRESETS.get(preset_id)
    return preset["columns"] if preset else []
