const cds = require('@sap/cds');
const { SELECT, UPDATE, INSERT } = require('@sap/cds/lib/ql/cds-ql');

const APPROVED = 'APPROVED'
const REQUESTED = 'REQUESTED'

module.exports = cds.service.impl(async function () {
  const { Employees, Departments, Roles, Projects, Assignments, Leaves } = this.entities;

  this.before('UPDATE', 'Employees', async (req) => {
    const {
      name, email, phone,
      dateOfBirth, dateOfJoining, dateOfExit,
      salary, department_ID, manager_ID
    } = req.data;
    // const { ID: employeeID } = req.params[0]
    const employeeID = req.params?.[0]?.ID || data?.ID

    // 1) Before updating an Employee first ensuring employee exists
    const existing = await SELECT.one.from(Employees).where({ ID: employeeID });
    if (!existing) return req.error('employeeNotFound', { id: employeeID });

    // 2) Gathering payload
    const payload = {};
    if (name) payload.name = name;
    if (email) payload.email = email;
    if (phone) payload.phone = phone;
    if (dateOfBirth) payload.dateOfBirth = dateOfBirth;
    if (dateOfJoining) payload.dateOfJoining = dateOfJoining;
    if (dateOfExit) payload.dateOfExit = dateOfExit;
    if (salary) payload.salary = salary;
    if (department_ID) payload.department_ID = department_ID;
    if (manager_ID) payload.manager_ID = manager_ID;

    // 3) Update only if there is something in the payload
    if (Object.keys(payload).length > 0) {
      await UPDATE(Employees, employeeID).set(payload);
    }

    // 4) Return updated employee
    const updated = await SELECT.one.from(Employees).where({ ID: employeeID });
    return updated;
  })


  /** ------------------------------------------------------------------
     *  Validations: Employees (CREATE/UPDATE)
     *  - email format
     *  - salary > 0
     *  - dateOfJoining < dateOfExit (if provided)
     *  ------------------------------------------------------------------ */
  this.before(['CREATE', 'UPDATE'], 'Employees', async (req) => {
    const data = req.data

    // Validating Email format if provided
    if (data.email) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(data.email)) { return req.error('invalidEmail') }
    }

    //Validating Salary > 0
    if (data.salary) {
      const salary = Number(data.salary)
      if (Number.isNaN(salary) || salary <= 0) {
        return req.error('invalidSalary');
      }
    }


    // Join/Exit dates: ensure join < exit (if exit provided)
    let joinDate = data.dateOfJoining;
    let exitDate = data.dateOfExit;

    if (req.event === 'UPDATE') {
      const empID = req.params?.[0]?.ID || data?.ID       //Handling for employee ID provided in params or payload
      if (!empID) return req.error('missingEmployeeID');
      if (!joinDate || !exitDate) {
        const current = await SELECT.one.from(Employees).where({ ID: empID }).columns('dateOfJoining', 'dateOfExit');
        if (!joinDate) joinDate = current?.dateOfJoining;
        if (!exitDate) exitDate = data.dateOfExit !== undefined ? data.dateOfExit : current?.dateOfExit;
      }
    }

    if (joinDate && exitDate && exitDate < joinDate) {
      return req.error('invalidDates');
    }



  })


  /** ------------------------------------------------------------------
    *  After READ: Employees — add virtual label "exitLabel"
    *  Demo heuristic: if dateOfExit is within next 45 days => "EndingSoon"
    *  ------------------------------------------------------------------ */

  this.after('READ', 'Employees', (rows) => {
    const list = Array.isArray(rows) ? rows : [rows];
    const now = new Date();
    const horizonDays = 45;

    for (const e of list) {
      e.exitLabel = null;
      if (!e?.dateOfExit) continue;
      const exit = new Date(e.dateOfExit);
      const diffDays = Math.floor((exit - now) / (1000 * 60 * 60 * 24));
      if (diffDays >= 0 && diffDays <= horizonDays) {
        e.exitLabel = 'EndingSoon';
      }
    }
  })


  /** ------------------------------------------------------------------
     *  Validations: Leaves (CREATE/UPDATE)
     *  - startDate < endDate
     *  ------------------------------------------------------------------ */
  this.after(['CREATE', 'UPDATE'], 'Leaves', async (req) => {
    const data = req.data;

    // Basic date order
    if (data.startDate && data.endDate && data.startDate >= data.endDate) {
      return req.error('invalidDates');
    }

  })


  /** ------------------------------------------------------------------
     * Bound Action: Leaves.approveLeave
     * - Approves a leave (status -> APPROVED)
     * - Phase 7 will restrict by roles (hr/admin/manager)
     * ------------------------------------------------------------------ */
  this.on('approveLeave', 'Leaves', async (req) => {
    const tx = cds.tx(req);
    const leaveID = req.params?.[0]?.ID;
    if (!leaveID) return req.error('missingLeaveID');


    // Ensure leave exists
    const leaveExisting = await SELECT.one.from(Leaves).where({ ID: leaveID });
    if (!leaveExisting) return req.error('leaveNotFound', { id: leaveID });


    // Update status to APPROVED
    if (leaveExisting.status === APPROVED) {
      return req.error('alreadyApproved');
    }
    try {
      await UPDATE(Leaves, leaveID).set({ status: APPROVED });
    } catch (error) {
      return req.error('wentWrong', { err: error })
    }



    const updated = await SELECT.one.from(Leaves).where({ ID: leaveID });
    return updated;

  })

  this.on('requestLeave', async (req) => {
    console.log(req.data)
    const { type,
      startDate,
      endDate } = req.data

    const employeeID = req.params?.[0]?.employee_ID || req.data?.employee_ID

    if (!employeeID || !type || !startDate || !endDate) {
      return req.error('missingFields')
    }
    if (startDate > endDate) {
      return req.error('invalidDates', { start: startDate, end: endDate })
    }
    const employee = await SELECT.one.from(Employees).where({ ID: employeeID })

    if (!employee) {
      return req.error('employeeNotFound', { id: employeeID })
    }

    const payload = {
      employee_ID: employeeID,
      type,
      startDate,
      endDate,
      status: REQUESTED
    };

    const insertLeave = await INSERT.into(Leaves).entries(payload)
    console.log(insertLeave.results[0])
    const leaveCreated = await SELECT.one.from(Leaves).where({ employee_ID: employeeID, status: REQUESTED });
    // console.log(leaveCreated)
    return leaveCreated

  })

  /** ------------------------------------------------------------------
     * Unbound Action: assignProject
     * - Validates employee, project, role
     * - Validates combined active allocation <= 100
     * - Creates Assignment and returns it
     * ------------------------------------------------------------------ */

  this.on('assignProject', async (req) => {
    console.log("3---------------------", req)
    if (!req.user.is('admin') && !req.user.is('hr')) {
      return req.error(403, 'Not authorized to assign projects');
    }
    const tx = cds.tx(req);

    // console.log(this.entities)
    const { employeeID, projectID, role_ID, roleName, allocation } = req.data;
    const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD

    // Basic validations
    if (!employeeID || !projectID) return req.error('missingIds');
    if (allocation == null || allocation < 0 || allocation > 100) {
      return req.error(400, 'invalidAllocation: allocation must be between 0 and 100');
    }

    // Existence checks
    const [emp, proj] = await Promise.all([
      SELECT.one.from(Employees).where({ ID: employeeID }),
      SELECT.one.from(Projects).where({ ID: projectID })
    ]);
    if (!emp) return req.error('employeeNotFound', { id: employeeID });
    if (!proj) return req.error('projectNotFound', { id: projectID });

    // Resolve role (by ID or by name)
    let roleId = role_ID;
    if (!roleId && roleName) {
      const roleRow = await SELECT.one.from(Roles).where({ name: roleName });
      if (!roleRow) return req.error('roleNotFound', { name: roleName });
      roleId = roleRow.ID;
    }
    if (!roleId) return req.error('missingRole');

    // // Calculate existing active allocation: startDate <= today AND (endDate is null OR endDate >= today)
    // const [{ total = 0 } = {}] = await SELECT
    //   .columns(`sum(allocation) as total`)
    //   .from(Assignments)
    //   .where`
    //     employee_ID = ${employeeID}
    //     and startDate <= ${today}
    //     and (endDate is null or endDate >= ${today})
    //   `;


    // Lock current active assignments to avoid concurrent insert races
    const activeAssignments = await tx.run(
      SELECT.from(Assignments)
        .where`
          employee_ID = ${employeeID}
          and startDate <= ${today}
          and (endDate is null or endDate >= ${today})
        `
        .forShareLock() // shared lock: stable read set; other tx can read but not modify
    );

    const sum = activeAssignments.reduce((acc, a) => acc + Number(a.allocation || 0), 0);

    const combined = sum + Number(allocation);
    if (combined > 100) {
      return req.error('insufficientAllocation', { combined: combined });
    }

    // Create assignment (startDate default today; endDate null)
    const payload = {
      employee_ID: employeeID,
      project_ID: projectID,
      role_ID: roleId,
      allocation,
      startDate: today,
      endDate: null
    };

    try {
      await INSERT.into(Assignments).entries(payload)
    } catch (error) {
      return req.error(400, error)
    }
    const created = await SELECT.one.from(Assignments).where({ employee_ID: employeeID, project_ID: projectID });
    return created;
  });



  /** ------------------------------------------------------------------
     * Unbound Function: employeeCountByDepartment
     * Returns many DepartmentCount (departmentID, departmentName, count)
     * ------------------------------------------------------------------ */
  this.on('employeeCountByDepartment', async () => {
    const rows = await SELECT
      .from(Employees)
      .columns('department_ID', 'count(*) as count')
      .groupBy('department_ID');

    // Fetch names and map typed result
    const result = [];
    for (const r of rows) {
      const dept = r.department_ID
        ? await SELECT.one.from(Departments).where({ ID: r.department_ID }).columns('name')
        : null;
      result.push({
        departmentID: r.department_ID || null,
        departmentName: dept?.name || (r.department_ID ? '(unknown)' : '(no department)'),
        count: Number(r.count) || 0
      });
    }
    return result;
  });


  /** ------------------------------------------------------------------
     * Unbound Function: allocationByEmployee
     * Returns AllocationSummary { employeeID, totalAllocation } across active
     * ------------------------------------------------------------------ */
  this.on('allocationByEmployee', async (req) => {
    const { employeeID } = req.data;
    if (!employeeID) return req.error('missingEmployeeID');

    if (req.user.is('employee') && employeeID !== req.user.id) {
      return req.error(403, 'Not authorized to view another employee allocation');
    }

    const today = new Date().toISOString().slice(0, 10);

    const [{ total = 0 } = {}] = await SELECT
      .columns(`sum(allocation) as total`)
      .from(Assignments)
      .where`
        employee_ID = ${employeeID}
        and startDate <= ${today}
        and (endDate is null or endDate >= ${today})
      `;

    return { employeeID, totalAllocation: Number(total) || 0 };
  });


})

