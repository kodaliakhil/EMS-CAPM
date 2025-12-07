using ems from '../db/schema';


/** Read-only reporting for HR & Managers (and Admin) */
service ReportingService @(path: '/reports',readonly) {


    /**
       * Employee directory summary with department and manager names.
    */
@restrict: [
    { grant: 'READ', to: ['admin','hr','manager'] }
  ]
    entity EmployeeDirectory as
        projection on ems.Employees {
            ID,
            name,
            email,
            phone,
            department.name as departmentName,
            manager.name    as managerName,
            dateOfJoining,
            dateOfExit

        }

@restrict: [
    { grant: 'READ', to: ['admin','hr','manager'] }
  ]
    entity AssignmentView    as
        projection on ems.Assignments {
            ID,
            employee.ID   as employeeID,
            employee.name as employeeName,
            project.ID    as projectID,
            project.name  as projectName,
            role.name     as roleName,
            allocation    as projectAllocation,
            startDate,
            endDate
        }


@restrict: [
    { grant: 'READ', to: ['admin','hr','manager'] }
  ]
    entity LeavesView        as
        projection on ems.Leaves {
            ID,
            employee.ID   as employeeID,
            employee.name as employeeName,
            type,
            startDate,
            endDate,
            status,
            createdAt,
            modifiedAt
        };

}
