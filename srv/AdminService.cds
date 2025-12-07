using ems from '../db/schema';


service AdminService @(path: '/admin', requires: 'admin') {
    entity Employees     as projection on ems.Employees;
    entity Departments   as projection on ems.Departments;
    entity Roles         as projection on ems.Roles;
    entity EmployeeRoles as projection on ems.EmployeeRoles;
    entity Projects      as projection on ems.Projects;
    entity Assignments   as projection on ems.Assignments;
    entity Leaves        as projection on ems.Leaves;
}
