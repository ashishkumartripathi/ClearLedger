import csv
import io
from decimal import Decimal
from typing import Optional

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy.orm import Session

from app.core.config import DISCLAIMER_TEXT
from app.models import Category, Transaction
from app.services.analytics import get_analytics_summary, month_bounds, parse_month_str


def _get_month_transactions(db: Session, user_id: int, month_str: Optional[str]) -> tuple[str, list[Transaction], dict[int, Category]]:
    norm_month, year, month = parse_month_str(month_str)
    start, end, _ = month_bounds(year, month)
    txs = (
        db.query(Transaction)
        .filter(
            Transaction.user_id == user_id,
            Transaction.tx_date >= start,
            Transaction.tx_date <= end,
        )
        .order_by(Transaction.tx_date.desc(), Transaction.id.desc())
        .all()
    )
    cats = {
        c.id: c
        for c in db.query(Category)
        .filter((Category.user_id.is_(None)) | (Category.user_id == user_id))
        .all()
    }
    return norm_month, txs, cats


def generate_csv_report(db: Session, user_id: int, month_str: Optional[str] = None) -> tuple[bytes, str]:
    norm_month, txs, cats = _get_month_transactions(db, user_id, month_str)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Date",
            "Clean Merchant",
            "Raw Description",
            "Payment Rail",
            "Direction",
            "Amount",
            "Category",
            "Categorization Source",
            "Confidence",
            "Explanation",
            "Needs Review",
        ]
    )
    for tx in txs:
        cat = cats.get(tx.category_id)
        writer.writerow(
            [
                tx.tx_date.isoformat(),
                tx.clean_merchant,
                tx.raw_description,
                tx.payment_rail or "",
                tx.direction,
                f"{Decimal(str(tx.amount)):.2f}",
                cat.name if cat else "Uncategorized",
                tx.category_source,
                f"{tx.confidence:.2f}",
                tx.explanation,
                "Yes" if tx.needs_review else "No",
            ]
        )
    return buf.getvalue().encode("utf-8-sig"), f"clearledger-{norm_month}.csv"


def generate_xlsx_report(db: Session, user_id: int, month_str: Optional[str] = None) -> tuple[bytes, str]:
    norm_month, txs, cats = _get_month_transactions(db, user_id, month_str)
    summary = get_analytics_summary(db, user_id, norm_month)

    wb = Workbook()
    header_fill = PatternFill(start_color="0F172A", end_color="0F172A", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True)

    # Sheet 1: Summary
    ws_sum = wb.active
    ws_sum.title = "Summary"
    ws_sum.append(["ClearLedger Monthly Report", norm_month])
    ws_sum["A1"].font = Font(bold=True, size=14)
    ws_sum.append([])
    ws_sum.append(["Metric", "Value"])
    for cell in ws_sum[3]:
        cell.fill = header_fill
        cell.font = header_font

    metrics = [
        ("Currency", summary["currency"]),
        ("Total Spent", float(summary["total_spent"])),
        ("Total Income", float(summary["total_income"])),
        ("Net Cashflow", float(summary["net_cashflow"])),
        ("Total Budget", float(summary["total_budget"])),
        ("Safe to Spend Today", float(summary["safe_to_spend_today"])),
        ("Needs Review Count", summary["needs_review_count"]),
        ("Unread Alerts", summary["unread_alerts_count"]),
    ]
    for label, val in metrics:
        ws_sum.append([label, val])
        if isinstance(val, float):
            ws_sum.cell(row=ws_sum.max_row, column=2).number_format = "#,##0.00"
    ws_sum.append([])
    ws_sum.append([DISCLAIMER_TEXT])
    ws_sum.column_dimensions["A"].width = 28
    ws_sum.column_dimensions["B"].width = 22

    # Sheet 2: Category Breakdown
    ws_cat = wb.create_sheet("Category Breakdown")
    ws_cat.append(["Category", "Group", "Spent", "Monthly Limit", "% Used", "Status", "Transactions"])
    for cell in ws_cat[1]:
        cell.fill = header_fill
        cell.font = header_font
    for c in summary["categories"]:
        ws_cat.append(
            [
                c["name"],
                c["group_type"],
                float(c["spent"]),
                float(c["monthly_limit"]),
                round(c["pct_used"] * 100, 1),
                c["status"],
                c["tx_count"],
            ]
        )
        ws_cat.cell(row=ws_cat.max_row, column=3).number_format = "#,##0.00"
        ws_cat.cell(row=ws_cat.max_row, column=4).number_format = "#,##0.00"
    ws_cat.column_dimensions["A"].width = 24
    ws_cat.column_dimensions["B"].width = 12
    ws_cat.column_dimensions["C"].width = 16
    ws_cat.column_dimensions["D"].width = 16

    # Sheet 3: Transactions
    ws_tx = wb.create_sheet("Transactions")
    ws_tx.append(
        ["Date", "Merchant", "Description", "Rail", "Direction", "Amount", "Category", "Source", "Explanation"]
    )
    for cell in ws_tx[1]:
        cell.fill = header_fill
        cell.font = header_font
    for tx in txs:
        cat = cats.get(tx.category_id)
        ws_tx.append(
            [
                tx.tx_date.isoformat(),
                tx.clean_merchant,
                tx.raw_description,
                tx.payment_rail or "",
                tx.direction,
                float(Decimal(str(tx.amount))),
                cat.name if cat else "Uncategorized",
                tx.category_source,
                tx.explanation,
            ]
        )
        ws_tx.cell(row=ws_tx.max_row, column=6).number_format = "#,##0.00"
    ws_tx.column_dimensions["A"].width = 12
    ws_tx.column_dimensions["B"].width = 24
    ws_tx.column_dimensions["C"].width = 36
    ws_tx.column_dimensions["I"].width = 42

    out = io.BytesIO()
    wb.save(out)
    return out.getvalue(), f"clearledger-{norm_month}.xlsx"


def generate_pdf_report(db: Session, user_id: int, month_str: Optional[str] = None) -> tuple[bytes, str]:
    norm_month, txs, cats = _get_month_transactions(db, user_id, month_str)
    summary = get_analytics_summary(db, user_id, norm_month)
    cur = summary["currency"]

    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=18 * mm,
    )
    styles = getSampleStyleSheet()
    elements = []

    elements.append(Paragraph(f"<b>ClearLedger — Monthly Expense Summary ({norm_month})</b>", styles["Title"]))
    elements.append(Spacer(1, 6))

    kpi_data = [
        ["Total Spent", "Total Income", "Net Cashflow", "Total Budget", "Safe to Spend / Day"],
        [
            f"{cur} {float(summary['total_spent']):,.2f}",
            f"{cur} {float(summary['total_income']):,.2f}",
            f"{cur} {float(summary['net_cashflow']):,.2f}",
            f"{cur} {float(summary['total_budget']):,.2f}",
            f"{cur} {float(summary['safe_to_spend_today']):,.2f}",
        ],
    ]
    kpi_table = Table(kpi_data, colWidths=[35 * mm] * 5)
    kpi_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    elements.append(kpi_table)
    elements.append(Spacer(1, 12))

    elements.append(Paragraph("<b>Category Breakdown</b>", styles["Heading2"]))
    cat_rows = [["Category", "Spent", "Limit", "% Used", "Status", "Count"]]
    for c in summary["categories"]:
        cat_rows.append(
            [
                c["name"],
                f"{cur} {float(c['spent']):,.2f}",
                f"{cur} {float(c['monthly_limit']):,.2f}" if c["monthly_limit"] > 0 else "—",
                f"{c['pct_used'] * 100:.0f}%" if c["monthly_limit"] > 0 else "—",
                c["status"].replace("_", " ").title(),
                str(c["tx_count"]),
            ]
        )
    if len(cat_rows) == 1:
        cat_rows.append(["No transactions recorded", "—", "—", "—", "—", "0"])

    cat_table = Table(cat_rows, colWidths=[48 * mm, 32 * mm, 32 * mm, 20 * mm, 28 * mm, 15 * mm])
    cat_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("ALIGN", (1, 1), (3, -1), "RIGHT"),
                ("ALIGN", (5, 1), (5, -1), "RIGHT"),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    elements.append(cat_table)
    elements.append(Spacer(1, 12))

    elements.append(Paragraph("<b>Recent Transactions (Top 25)</b>", styles["Heading2"]))
    tx_rows = [["Date", "Merchant", "Category", "Source", "Amount"]]
    for tx in txs[:25]:
        cat = cats.get(tx.category_id)
        sign = "+" if tx.direction == "credit" else "-"
        tx_rows.append(
            [
                tx.tx_date.isoformat(),
                tx.clean_merchant[:28],
                (cat.name if cat else "Uncategorized")[:20],
                tx.category_source,
                f"{sign}{cur} {float(Decimal(str(tx.amount))):,.2f}",
            ]
        )
    if len(tx_rows) == 1:
        tx_rows.append(["—", "No transactions in this period", "—", "—", "—"])

    tx_table = Table(tx_rows, colWidths=[24 * mm, 52 * mm, 38 * mm, 28 * mm, 33 * mm])
    tx_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("ALIGN", (4, 1), (4, -1), "RIGHT"),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                ("PADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    elements.append(tx_table)
    elements.append(Spacer(1, 14))
    elements.append(Paragraph(f"<i>{DISCLAIMER_TEXT}</i>", styles["Normal"]))

    doc.build(elements)
    return buf.getvalue(), f"clearledger-{norm_month}.pdf"
