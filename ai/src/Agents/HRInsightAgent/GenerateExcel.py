import pandas as pd
import numpy as np
from datetime import datetime, timedelta
import random

np.random.seed(42)
random.seed(42)

# === CONFIG ===
n_employees = 120
start_date = datetime(2020, 1, 1)
end_date = datetime(2025, 12, 31)
file_path = "data/hr_test_october_2025.xlsx"

# === DATA GENERATION ===
data = []

departments = ["IT", "Sales", "HR", "Finance", "Marketing", "Operations"]
roles = {
    "IT": ["Developer", "DevOps", "QA", "Architect"],
    "Sales": ["Rep", "Manager", "Director"],
    "HR": ["Recruiter", "BP", "Admin"],
    "Finance": ["Accountant", "Controller"],
    "Marketing": ["Specialist", "Manager"],
    "Operations": ["Coordinator", "Analyst"]
}

for i in range(1, n_employees + 1):
    emp_id = f"E{str(i).zfill(3)}"
    dept = random.choice(departments)
    role = random.choice(roles[dept])
    
    # Hire date: 2020–2025
    hire_date = start_date + timedelta(days=random.randint(0, (end_date - start_date).days))
    
    # Termination: 20% chance, only if hired > 6 months ago
    termination_date = None
    if random.random() < 0.2 and (datetime.now() - hire_date).days > 180:
        term_date = hire_date + timedelta(days=random.randint(180, 1800))
        if term_date < datetime.now():
            termination_date = term_date.strftime("%Y-%m-%d")
    
    # Absences: 0–20 days
    absences = round(random.uniform(0, 20), 1)
    
    # Total days: ~260 per year, prorated
    years_active = (min(datetime.now(), datetime.now() if not termination_date else datetime.strptime(termination_date, "%Y-%m-%d")) - hire_date).days / 365
    total_days = round(260 * max(years_active, 0.1), 1)
    
    # Satisfaction: 1.0 to 5.0
    satisfaction = round(random.uniform(1.0, 5.0), 1)
    
    data.append({
        "employee_id": emp_id,
        "hire_date": hire_date.strftime("%Y-%m-%d"),
        "termination_date": termination_date,
        "absences": absences,
        "total_days": total_days,
        "satisfaction_score": satisfaction,
        "department": dept,
        "role": role,
        "salary": random.randint(50000, 120000),
        "location": random.choice(["Paris", "Lyon", "Remote", "Toulouse"])
    })

# === CREATE DATAFRAME ===
df = pd.DataFrame(data)

# === ADD REALISM: Some bad data (for validation testing) ===
df.loc[5, "hire_date"] = "invalid-date"
df.loc[10, "satisfaction_score"] = 6.5  # Out of range
df.loc[15, "absences"] = -5  # Negative

# === SAVE TO EXCEL ===
with pd.ExcelWriter(file_path, engine='openpyxl') as writer:
    df.to_excel(writer, sheet_name="HR Data", index=False)
    
    # Add a dummy sheet to test sheet detection
    pd.DataFrame({"note": ["This is not HR data"]}).to_excel(writer, sheet_name="Notes", index=False)

print(f"Test Excel file generated: {file_path}")
print(f"   → {len(df)} employees")
print(f"   → {df['termination_date'].notna().sum()} terminations")
print(f"   → Use with: read_hr_excel(file_path='{file_path}')")