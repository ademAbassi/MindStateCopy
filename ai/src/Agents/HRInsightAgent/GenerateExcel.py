# generate_small_test_excel.py
import pandas as pd
import random
from datetime import datetime, timedelta

# === CONFIG  ===
n_employees = 10                     
start_date = datetime(2020, 1, 1)
end_date = datetime(2025, 12, 31)
file_path = "data/hr_test.xlsx"

# === FIXED SEED FOR REPRODUCIBILITY ===
random.seed(42)

# === DATA ===
departments = ["IT", "Sales", "HR", "Finance", "Marketing", "Operations"]
roles = {
    "IT": ["Developer", "DevOps", "QA", "Architect"],
    "Sales": ["Rep", "Manager", "Director"],
    "HR": ["Recruiter", "BP", "Admin"],
    "Finance": ["Accountant", "Controller"],
    "Marketing": ["Specialist", "Manager"],
    "Operations": ["Coordinator", "Analyst"]
}

data = []

for i in range(1, n_employees + 1):
    emp_id = f"E{str(i).zfill(3)}"
    dept = random.choice(departments)
    role = random.choice(roles[dept])
    
    hire_date = start_date + timedelta(days=random.randint(0, (end_date - start_date).days))
    
    # 20% chance of termination
    termination_date = None
    if random.random() < 0.2 and (datetime.now() - hire_date).days > 180:
        term_date = hire_date + timedelta(days=random.randint(180, 1800))
        if term_date < datetime.now():
            termination_date = term_date.strftime("%Y-%m-%d")
    
    absences = round(random.uniform(0, 20), 1)
    years_active = (datetime.now() - hire_date).days / 365
    total_days = round(260 * max(years_active, 0.1), 1)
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

# === DATAFRAME ===
df = pd.DataFrame(data)

# === OPTIONAL: Add one bad row for testing validation ===
df.loc[5, "hire_date"] = "invalid-date"  

# === SAVE ===
df.to_excel(file_path, sheet_name="HR Data", index=False, engine="openpyxl")

print(f"Small test file created: {file_path}")
print(f"   → {len(df)} employees")
print(f"   → {df['termination_date'].notna().sum()} terminations")
print(f"   → Use with: read_hr_excel('hr_test_october_2025.xlsx')")