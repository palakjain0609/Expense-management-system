import React from "react";

const CATEGORIES = ["Travel", "Food", "Accommodation", "Office Supplies", "Other"];
const STATUSES = ["Pending", "Approved", "Rejected"];

/**
 * ExpenseFilters
 * Reusable search & dropdown filter bar for Admin, Manager, and User tables.
 */
export default function ExpenseFilters({
  filters,
  onChange,
  onReset,
  employees = [],
  showEmployeeFilter = false,
  showCategoryFilter = true,
}) {
  const handleField = (field) => (e) => {
    onChange({ ...filters, [field]: e.target.value });
  };

  return (
    <div className="filter-bar">
      <div className="filter-item" style={{ flex: "1.5 1 200px" }}>
        <label>Search</label>
        <input
          type="text"
          className="form-control"
          placeholder="Search description, category..."
          value={filters.search || ""}
          onChange={handleField("search")}
        />
      </div>

      {showEmployeeFilter && (
        <div className="filter-item">
          <label>Employee</label>
          <select
            className="form-control"
            value={filters.employee_id || ""}
            onChange={handleField("employee_id")}
          >
            <option value="">All Employees</option>
            {employees.map((emp) => (
              <option key={emp.User_ID} value={emp.User_ID}>
                {emp.Full_Name} ({emp.Role})
              </option>
            ))}
          </select>
        </div>
      )}

      {showCategoryFilter && (
        <div className="filter-item">
          <label>Category</label>
          <select
            className="form-control"
            value={filters.category || ""}
            onChange={handleField("category")}
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="filter-item">
        <label>Status</label>
        <select
          className="form-control"
          value={filters.status || ""}
          onChange={handleField("status")}
        >
          <option value="">All Statuses</option>
          {STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-item">
        <label>From Date</label>
        <input
          type="date"
          className="form-control"
          value={filters.date_from || ""}
          onChange={handleField("date_from")}
        />
      </div>

      <div className="filter-item">
        <label>To Date</label>
        <input
          type="date"
          className="form-control"
          value={filters.date_to || ""}
          onChange={handleField("date_to")}
        />
      </div>

      <div>
        <button type="button" className="btn btn-secondary" onClick={onReset}>
          Clear
        </button>
      </div>
    </div>
  );
}
