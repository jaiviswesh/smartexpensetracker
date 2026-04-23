from flask import Flask, render_template, request, jsonify
import sqlite3
import os
from datetime import datetime, date
import calendar

app = Flask(__name__)
DB_PATH = "expenses.db"

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    conn.execute("""
        CREATE TABLE IF NOT EXISTS expenses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            amount REAL NOT NULL,
            category TEXT NOT NULL,
            date TEXT NOT NULL,
            note TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS budgets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            category TEXT UNIQUE NOT NULL,
            monthly_limit REAL NOT NULL
        )
    """)
    conn.commit()
    conn.close()

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/expenses", methods=["GET"])
def get_expenses():
    conn = get_db()
    month = request.args.get("month")
    category = request.args.get("category")
    query = "SELECT * FROM expenses WHERE 1=1"
    params = []
    if month:
        query += " AND strftime('%Y-%m', date) = ?"
        params.append(month)
    if category and category != "all":
        query += " AND category = ?"
        params.append(category)
    query += " ORDER BY date DESC, id DESC"
    rows = conn.execute(query, params).fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])

@app.route("/api/expenses", methods=["POST"])
def add_expense():
    data = request.json
    conn = get_db()
    conn.execute(
        "INSERT INTO expenses (title, amount, category, date, note) VALUES (?, ?, ?, ?, ?)",
        (data["title"], float(data["amount"]), data["category"], data["date"], data.get("note", ""))
    )
    conn.commit()
    conn.close()
    return jsonify({"status": "ok"})

@app.route("/api/expenses/<int:eid>", methods=["DELETE"])
def delete_expense(eid):
    conn = get_db()
    conn.execute("DELETE FROM expenses WHERE id = ?", (eid,))
    conn.commit()
    conn.close()
    return jsonify({"status": "ok"})

@app.route("/api/expenses/<int:eid>", methods=["PUT"])
def update_expense(eid):
    data = request.json
    conn = get_db()
    conn.execute(
        "UPDATE expenses SET title=?, amount=?, category=?, date=?, note=? WHERE id=?",
        (data["title"], float(data["amount"]), data["category"], data["date"], data.get("note", ""), eid)
    )
    conn.commit()
    conn.close()
    return jsonify({"status": "ok"})

@app.route("/api/summary", methods=["GET"])
def get_summary():
    conn = get_db()
    month = request.args.get("month", datetime.now().strftime("%Y-%m"))
    # Total this month
    total = conn.execute(
        "SELECT COALESCE(SUM(amount), 0) as total FROM expenses WHERE strftime('%Y-%m', date) = ?",
        (month,)
    ).fetchone()["total"]
    # By category
    cats = conn.execute(
        "SELECT category, COALESCE(SUM(amount), 0) as total FROM expenses WHERE strftime('%Y-%m', date) = ? GROUP BY category ORDER BY total DESC",
        (month,)
    ).fetchall()
    # Daily trend (last 30 days)
    trend = conn.execute(
        "SELECT date, COALESCE(SUM(amount), 0) as total FROM expenses WHERE strftime('%Y-%m', date) = ? GROUP BY date ORDER BY date",
        (month,)
    ).fetchall()
    # Previous month
    y, m = map(int, month.split("-"))
    if m == 1:
        prev = f"{y-1}-12"
    else:
        prev = f"{y}-{m-1:02d}"
    prev_total = conn.execute(
        "SELECT COALESCE(SUM(amount), 0) as total FROM expenses WHERE strftime('%Y-%m', date) = ?",
        (prev,)
    ).fetchone()["total"]
    conn.close()
    return jsonify({
        "total": total,
        "prev_total": prev_total,
        "by_category": [dict(r) for r in cats],
        "daily_trend": [dict(r) for r in trend]
    })

@app.route("/api/budgets", methods=["GET"])
def get_budgets():
    conn = get_db()
    rows = conn.execute("SELECT * FROM budgets").fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])

@app.route("/api/budgets", methods=["POST"])
def set_budget():
    data = request.json
    conn = get_db()
    conn.execute(
        "INSERT INTO budgets (category, monthly_limit) VALUES (?, ?) ON CONFLICT(category) DO UPDATE SET monthly_limit=excluded.monthly_limit",
        (data["category"], float(data["limit"]))
    )
    conn.commit()
    conn.close()
    return jsonify({"status": "ok"})

if __name__ == "__main__":
    init_db()
    app.run(debug=True, port=5000)
