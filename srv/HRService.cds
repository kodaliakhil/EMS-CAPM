using ems from '../db/schema';

service HRService @(
    path    : '/hr',
    requires: 'authenticated-user'
) {


    //---------------------------------------------------------------------------------//


    @restrict: [
        {
            grant: 'READ',
            to   : [
                'admin',
                'hr'
            ]
        },
        // READ: managers see only employees from their own department
        {
            grant: 'READ',
            to   : 'manager',
            where: 'department_ID = $user.department_ID'
        },
        // READ: employees can only read themselves
        {
            grant: 'READ',
            to   : 'employee',
            where: 'ID = $user.id'
        },
        // WRITE: only HR & admin
        {
            grant: [
                'CREATE',
                'UPDATE',
                'DELETE'
            ],
            to   : [
                'admin',
                'hr'
            ]
        }

    ]
    @cds.redirection.target // ems.Employees is being used as projection multiple time in a single service which causes Ambiguity
    entity Employees       as
        projection on ems.Employees {
            *,
            virtual exitLabel : String
        };


    //---------------------------------------------------------------------------------//


    /**
       * Departments: READ everyone who has role (hr/manager/admin); WRITE only hr/admin
       */
    @restrict: [
        {
            grant: 'READ',
            to   : [
                'admin',
                'hr',
                'manager'
            ]
        },
        {
            grant: [
                'CREATE',
                'UPDATE',
                'DELETE'
            ],
            to   : [
                'admin',
                'hr'
            ]
        }
    ]
    entity Departments     as projection on ems.Departments;


    //---------------------------------------------------------------------------------//


    entity Projects        as projection on ems.Projects;
    entity Roles           as projection on ems.Roles;


    //---------------------------------------------------------------------------------//


    /**
       * Leaves: READ scoping similar to Employees; WRITE only hr/admin.
       * (Employees will "create" via the requestLeave action, not direct entity POST.)
       */
    @restrict: [
        {
            grant: 'READ',
            to   : [
                'admin',
                'hr'
            ]
        },
        {
            grant: 'READ',
            to   : 'manager',
            where: 'employee.department_ID = $user.department_ID'
        },
        {
            grant: 'READ',
            to   : 'employee',
            where: 'employee_ID = $user.id'
        },
        {
            grant: [
                'CREATE',
                'UPDATE',
                'DELETE'
            ],
            to   : [
                'admin',
                'hr'
            ]
        }
    ]

    entity Leaves          as projection on ems.Leaves
        actions {
            // Bound action to approve a specific leave instance
            action approveLeave() returns Leaves @requires: [
                'admin',
                'hr',
                'manager'
            ];
        };

    //---------------------------------------------------------------------------------//


    entity Assignments     as projection on ems.Assignments;


    //---------------------------------------------------------------------------------//



 /**
   * Denormalized view (read-only by nature)
   */
  @restrict: [
    { grant: 'READ', to: ['admin', 'hr'] },
    { grant: 'READ', to: 'manager', where: 'departmentID = $user.department_ID' },
    { grant: 'READ', to: 'employee', where: 'ID = $user.id' }
  ]


    entity EmployeeDetails as
        projection on ems.Employees {
            ID,
            name,
            email,
            phone,
            dateOfBirth,
            dateOfJoining,
            dateOfExit,
            salary,
            department.ID         as departmentID,
            department.name       as departmentName,
            department.costCenter as departmentCostCenter,
            manager.ID            as managerID,
            manager.name          as managerName,
            createdAt,
            modifiedAt
        }

    //---------------------------------------------------------------------------------//


    /**
       * Types for function returns
       */
    type DepartmentCount   : {
        departmentID   : UUID;
        departmentName : String(100);
        count          : Integer;
    }

    type AllocationSummary : {
        employeeID      : UUID;
        totalAllocation : Integer;
    }


    /**
       * Unbound actions
       */

    action   assignProject(employeeID: UUID,
                           projectID: UUID,
                           roleID: UUID,
                           roleName: String(60),
                           allocation: Integer)     returns Assignments @requires: ['admin','hr']; // return the created Assignment row (base entity type is fine)

    // action to request leave
    action   requestLeave(employee_ID: UUID,
                          type: ems.LeaveType,
                          startDate: Date,
                          endDate: Date)            returns Leaves @requires: ['employee','hr'];


    /**
       * Unbound functions
       */
    function employeeCountByDepartment()            returns many DepartmentCount @requires: ['admin','hr','manager'];

    function allocationByEmployee(employeeID: UUID) returns AllocationSummary @requires: ['admin','hr','manager','employee'];


}
