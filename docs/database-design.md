# MCUT University SMS — Database Design

## ER Diagram (Mermaid)

```mermaid
erDiagram
  PROFILES ||--o| STUDENTS : has
  PROFILES ||--o| TEACHERS : has
  PROFILES ||--o{ NOTIFICATIONS : receives
  PROFILES ||--o{ ACTIVITY_LOGS : acts

  DEPARTMENTS ||--o{ STUDENTS : contains
  DEPARTMENTS ||--o{ TEACHERS : contains
  DEPARTMENTS ||--o{ COURSES : owns
  DEPARTMENTS ||--o{ FEE_STRUCTURES : targets

  ACADEMIC_TERMS ||--o{ COURSE_OFFERINGS : offers
  ACADEMIC_TERMS ||--o{ FEE_STRUCTURES : applies
  ACADEMIC_TERMS ||--o{ FEE_INVOICES : bills

  COURSES ||--o{ COURSE_OFFERINGS : instantiated
  TEACHERS ||--o{ COURSE_OFFERINGS : teaches

  COURSE_OFFERINGS ||--o{ ENROLLMENTS : enrolls
  COURSE_OFFERINGS ||--o{ EXAMINATIONS : exams

  STUDENTS ||--o{ ENROLLMENTS : takes
  STUDENTS ||--o{ RESULTS : earns
  STUDENTS ||--o{ FEE_INVOICES : billed

  ENROLLMENTS ||--o{ ATTENDANCE : tracks
  EXAMINATIONS ||--o{ RESULTS : produces

  FEE_INVOICES ||--o{ FEE_PAYMENTS : paid_via
