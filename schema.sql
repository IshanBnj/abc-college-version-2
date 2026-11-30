-- ABC College Registration Portal. Run once:  mysql -u root -p < schema.sql
CREATE DATABASE IF NOT EXISTS vct_portal CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE vct_portal;

CREATE TABLE IF NOT EXISTS departments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  is_common BOOLEAN NOT NULL DEFAULT FALSE,        -- the 'Common' row holds AEC, IDC and CVAC papers
  needs_review BOOLEAN NOT NULL DEFAULT FALSE      -- set for a new department until the admin reviews its fees
);

CREATE TABLE IF NOT EXISTS papers (                -- the "Syllabus and Fee Structure"
  id VARCHAR(40) PRIMARY KEY,
  department_id INT NOT NULL,
  semester TINYINT NOT NULL,
  paper_type ENUM('CC','MIN','SEC','IDC','AEC','CVAC','SI','DISS','DSC') NOT NULL,
  code VARCHAR(20) NOT NULL,
  title VARCHAR(150) NOT NULL,
  minor_slot ENUM('M-1','M-2') NULL,
  alt_group ENUM('DISS','DSC') NULL,               -- Semester 7 and 8: dissertation OR additional DSC
  is_practical BOOLEAN NOT NULL DEFAULT FALSE,
  reg_fee INT NOT NULL,                            -- semester registration fee (rupees)
  exam_fee INT NOT NULL,                           -- CU examination fee (rupees)
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE,
  INDEX idx_dept_sem (department_id, semester)
);

CREATE TABLE IF NOT EXISTS students (
  id INT AUTO_INCREMENT PRIMARY KEY,
  college_roll VARCHAR(20) NOT NULL UNIQUE,        -- login ID
  password_hash VARCHAR(100) NOT NULL,             -- bcrypt hash, never the password
  name VARCHAR(100) NOT NULL,
  cu_roll VARCHAR(20) NOT NULL UNIQUE,
  reg_no VARCHAR(20) NOT NULL UNIQUE,
  department_id INT NOT NULL,
  current_sem TINYINT NOT NULL,
  failed_attempts TINYINT NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (department_id) REFERENCES departments(id)
);

CREATE TABLE IF NOT EXISTS student_minors (
  student_id INT NOT NULL,
  minor_slot ENUM('M-1','M-2') NOT NULL,
  department_id INT NOT NULL,
  PRIMARY KEY (student_id, minor_slot),
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  FOREIGN KEY (department_id) REFERENCES departments(id)
);

CREATE TABLE IF NOT EXISTS admins (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(40) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  failed_attempts TINYINT NOT NULL DEFAULT 0,
  locked_until DATETIME NULL
);

CREATE TABLE IF NOT EXISTS registration_windows (
  id INT AUTO_INCREMENT PRIMARY KEY,
  reg_type ENUM('sem','exam','cu') NOT NULL,       -- semester registration / CU exam fee / CU registration
  semester TINYINT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  flat_fee INT NULL                                -- only for reg_type = 'cu'
);

CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  txn_id VARCHAR(20) NOT NULL UNIQUE,
  student_id INT NOT NULL,
  window_id INT NOT NULL,
  amount INT NOT NULL,
  payment_method VARCHAR(30) NOT NULL,
  alt_group VARCHAR(4) NULL,
  exam_form_name VARCHAR(150) NULL,
  exam_form_pdf LONGBLOB NULL,                     -- PDF uploaded before paying the CU exam fee
  paid_on TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_student_window (student_id, window_id),   -- no double payment
  FOREIGN KEY (student_id) REFERENCES students(id),
  FOREIGN KEY (window_id) REFERENCES registration_windows(id)
);

CREATE TABLE IF NOT EXISTS payment_items (         -- snapshot, so an old receipt never changes
  id INT AUTO_INCREMENT PRIMARY KEY,
  payment_id INT NOT NULL,
  paper_code VARCHAR(20) NOT NULL,
  paper_title VARCHAR(150) NOT NULL,
  department_name VARCHAR(80) NOT NULL,
  fee INT NOT NULL,
  FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notices (
  id INT AUTO_INCREMENT PRIMARY KEY,
  kind ENUM('normal','fee') NOT NULL,
  title VARCHAR(200) NOT NULL,
  body TEXT,
  file_name VARCHAR(150) NULL,
  file_type VARCHAR(40) NULL,
  file_data LONGBLOB NULL,                         -- uploaded image or PDF
  posted_on DATE NOT NULL,
  expires_on DATE NOT NULL,                        -- deleted automatically after this date
  window_id INT NULL,                              -- the registration this fee notice announces
  INDEX idx_exp (expires_on)
);

CREATE TABLE IF NOT EXISTS notice_reads (          -- drives the "new notice" alert of each student
  student_id INT NOT NULL,
  notice_id INT NOT NULL,
  PRIMARY KEY (student_id, notice_id),
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  FOREIGN KEY (notice_id) REFERENCES notices(id) ON DELETE CASCADE
);
