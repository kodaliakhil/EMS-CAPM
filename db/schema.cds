using {
  cuid,
  managed
} from '@sap/cds/common';

namespace ems;


entity Departments : cuid, managed {
  name       : String(100);
  costCenter : String;
  employees  : Composition of many Employees
                 on employees.department = $self;
}

@odata.etag: 'modifiedAt'
entity Roles : cuid, managed {
  name : String(60);
}


@odata.etag: 'modifiedAt'
entity Employees : cuid, managed {
  name          : String(100);
  email         : String(255);
  phone         : String(30);
  dateOfBirth   : Date;
  dateOfJoining : Date;
  dateOfExit    : Date;
  salary        : Decimal(15, 2);
  department    : Association to Departments;
  manager       : Association to Employees;
  assignments   : Composition of many Assignments
                    on assignments.employee = $self;
  leaves        : Composition of many Leaves
                    on leaves.employee = $self;
}


/**
 * Many-to-many link between Employees and Roles
 */
entity EmployeeRoles : managed {
  key employee : Association to Employees;
  key role     : Association to Roles;
}


/**
 * Projects & staffing
 */

@odata.etag: 'modifiedAt'
entity Projects : cuid, managed {
  name        : String(120);
  startDate   : Date;
  endDate     : Date;
  assignments : Composition of many Assignments
                  on assignments.project = $self;
}


@odata.etag: 'modifiedAt'
entity Assignments : cuid, managed {
  employee   : Association to Employees;
  project    : Association to Projects;
  role       : Association to Roles;
  allocation : Integer;
  // @title = 'Allocation %'; // 0..100
  startDate  : Date;
  endDate    : Date;
}


/**
 * Leave management
 */
type LeaveType   : String enum {
  ANNUAL;
  SICK;
  UNPAID;
  COMP_OFF;
}

type LeaveStatus : String enum {
  REQUESTED;
  APPROVED;
  REJECTED;
  CANCELLED;
}


@odata.etag: 'modifiedAt'
entity Leaves : cuid, managed {
  employee  : Association to Employees;
  type      : LeaveType;
  startDate : Date;
  endDate   : Date;
  status    : LeaveStatus default 'REQUESTED';
}
