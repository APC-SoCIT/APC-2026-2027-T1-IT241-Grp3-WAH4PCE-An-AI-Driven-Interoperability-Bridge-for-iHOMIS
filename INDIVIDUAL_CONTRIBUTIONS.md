# Individual Contributions

## Team: Merge Conflict
**Project:** WAH4PCE — An AI-Driven Interoperability Bridge for iHOMIS

---

### 1. Qelvin Joszeler D. Nagales (GitHub: [QelvinNagales](https://github.com/QelvinNagales))
* **Core Role:** Project Lead & Lead Technical Writer
* **Summary:** Serves as the project lead, managing the team's testing protocols and taking full ownership of comprehensive project documentation.
* **Key Responsibilities:**
  * **Use Case Development:** Designs the Use Case Diagram (UCD) and writes the detailed UCD full descriptions to outline system interactions.
  * **Quality Assurance:** Develops specific Test Cases to ensure the system meets all functional requirements and handles bugs effectively.
  * **Documentation Management:** Leads the drafting, review, and finalization of all overall project documentation.

#### GitHub Commits
* `docs: add WAH4PCE interoperability test cases spreadsheet` (2026-09-23)
* `Merge branch 'main' into feat/revisions` (2026-09-23)
* `Uploaded the activity diagram progress and revisions from 1st to 4th revision` (2026-09-20)
* `Merge pull request #37 from APC-SoCIT/feat/revisions` (2026-08-18)
* `docs: add backup files for use case diagrams and full descriptions` (2026-08-18)
* `Merge pull request #31 from APC-SoCIT/feat/revisions` (2026-08-15)
* `Added the 3rd revision of the Use Case diagram full description` (2026-08-15)
* `moved the Test case into a folder to make it more organized` (2026-08-15)
* `Add files via upload` (2026-08-15)
* `Merge pull request #23 from APC-SoCIT/feat/revisions` (2026-08-09)
* `Add files via upload` (2026-08-09)
* `Add files via upload` (2026-07-30)
* `Update README with additional test information` (2026-07-27)

---

### 2. Vince Nelmar P. Alobin (GitHub: [Vince0028](https://github.com/Vince0028))
* **Core Role:** Co-leader, Prototype Developer & Systems Architect
* **Summary:** Drives the technical execution by developing and deploying the working prototype, leading the database migration and gateway features, and wiring end-to-end hospital interoperability.
* **Key Responsibilities:**
  * **Prototype Development:** Builds and refines the working prototype of `adapt-ipaas`, `ihomis`, `wah-hospital`, and the Go deterministic mapper.
  * **Architectural Mapping:** Creates foundational technical diagrams, including the Context Diagram, Container Diagram, C4 Level 4 Code Diagrams, and Entity Relationship Diagram (ERD).
  * **Database & Gateway Engineering:** Designed the shared MongoDB `$jsonSchema` definitions/migration scripts, merged and refactored Batch 1 Gateway modules (Providers, Practitioners, API Keys, System Logs, Settings) with full CRUD, and added the Wahtermelon Partner API AI/fallback transformation pipeline.
  * **Deployment & Infrastructure:** Configured Proxmox standalone deployments (`systemd`, MongoDB, Go mapper), Docker setups, and public/SSH Cloudflare Tunnels for remote team access.
  * **System Analysis:** Collaborates on the Use Case Diagram (UCD) to define how users interact with the system architecture.

#### GitHub Commits
* `docs: add Proxmox server navigation and defense cheat sheet` (2026-12-07)
* `feat: add interactive mapping comparison view page` (2026-12-07)
* `docs: add Proxmox server navigation guide and partner API documentation` (2026-12-07)
* `feat: add transactions api route, dashboard, and transactions pages` (2026-12-07)
* `feat: add API endpoints and management pages for API keys and practitioners` (2026-12-07)
* `docs: add partner setup guide document` (2026-12-07)
* `feat: add shared MongoDB schema definition and validation helpers` (2026-12-07)
* `refactor: add Wahtermelon partner API integration and portal pages for iHOMIS interoperability` (2026-12-07)
* `feat: add adapt-ipaas ingestion API and iHOMIS wahtermelon portal integration` (2026-12-07)
* `feat: add core ingestion pipeline, AI mapping, and partner API integration to adapt-ipaas and ihomis` (2026-12-07)
* `refactor(batch1): simplify System Logs and Settings pages with apiJson` (2026-12-07)
* `refactor(batch1): simplify API Keys page with FormControls and apiJson` (2026-12-07)
* `refactor(batch1): simplify Practitioners page with apiJson` (2026-12-07)
* `refactor(batch1): simplify Providers page with FormControls and apiJson` (2026-12-07)
* `refactor(batch1): simplify gateway API routes with shared response helpers` (2026-12-07)
* `refactor(batch1): slim shared backend helpers and add apiJson client helper` (2026-12-07)
* `feat: add frontend pages and mongodb schema for adapt-ipaas system` (2026-12-07)
* `feat: add Docker configuration and comprehensive project documentation in README` (2026-12-07)
* `docs: add dockerignore and system documentation readme` (2026-12-07)
* `docs: add Proxmox server navigation and defense guide` (2026-12-07)
* `feat: add incoming requests pages and Supabase-to-MongoDB sync script` (2026-12-07)
* `feat: add script to sync ADAPT data from Supabase to MongoDB` (2026-12-07)
* `feat: add ingest API route and practitioners page for iHOMIS integration` (2026-12-07)
* `feat: add frontend pages for API keys, logs, practitioners, providers, and settings` (2026-12-07)
* `feat: add ingest API route and core app components for adapt-ipaas` (2026-12-07)
* `Merge branch 'main' of https://github.com/APC-SoCIT/APC-2026-2027-T1-IT241-Grp3-WAH4PCE-An-AI-Driven-Interoperability-Bridge-for-iHOMIS` (2026-12-07)
* `feat: add backend API routes and configuration for adapt-ipaas platform` (2026-12-07)
* `feat: add Proxmox and Docker deployment configuration with authentication API routes` (2026-12-05)
* `feat: initialize system architecture with adapt-ipaas core components and documentation` (2026-12-05)
* `Merge branch 'main' of https://github.com/APC-SoCIT/APC-2026-2027-T1-IT241-Grp3-WAH4PCE-An-AI-Driven-Interoperability-Bridge-for-iHOMIS` (2026-10-14)
* `Remove outdated code diagrams and add new granular code diagrams for system administration, clinical data exchange, and data translation processes.` (2026-10-14)
* `docs: update title in UC1 Request Health Data diagram to include example reference` (2026-10-12)
* `docs: update references to Local LLM Engine to Local Gemma 4 LLM Engine across diagrams and documentation` (2026-10-09)
* `Add C4 Level 4 Code Diagrams for various components and use cases` (2026-10-09)
* `docs: update C4 level 4 code diagrams for health data requests, processing workflows, and privacy consent validation` (2026-10-09)
* `Merge branch 'main' of https://github.com/APC-SoCIT/APC-2026-2027-T1-IT241-Grp3-WAH4PCE-An-AI-Driven-Interoperability-Bridge-for-iHOMIS` (2026-10-08)
* `docs: update C4 level 4 code diagrams for health data requests, processing workflows, and privacy consent validation` (2026-10-08)
* `docs: add C4 level 4 code diagrams for health data requests and processing workflows` (2026-10-05)
* `Merge branch 'main' of https://github.com/APC-SoCIT/APC-2026-2027-T1-IT241-Grp3-WAH4PCE-An-AI-Driven-Interoperability-Bridge-for-iHOMIS into feat/organize-folder-structure` (2026-09-23)
* `Merge pull request #69 from APC-SoCIT/main` (2026-09-23)
* `component 1st rev` (2026-09-23)
* `container 2nd rev` (2026-09-23)
* `container 1st rev` (2026-09-23)
* `context 2nd rev` (2026-09-23)
* `context daigram 1st rev` (2026-09-22)
* `feat: add system context diagram for WAH4PCE interoperability server` (2026-09-22)
* `feat: add adapt iPaaS container diagram` (2026-09-22)
* `feat: add initial component diagram for ADAPT iPaaS` (2026-09-22)
* `activity diagram puml` (2026-09-22)
* `Merge branch 'main' of https://github.com/APC-SoCIT/APC-2026-2027-T1-IT241-Grp3-WAH4PCE-An-AI-Driven-Interoperability-Bridge-for-iHOMIS` (2026-09-22)
* `Refactor code structure for improved readability and maintainability` (2026-09-22)
* `docs: update use case diagram and full description documents to 4th revision` (2026-09-09)
* `Merge pull request #45 from APC-SoCIT/main` (2026-09-07)
* `Merge pull request #34 from APC-SoCIT/feat/revisions` (2026-08-16)
* `Refactor code structure for improved readability and maintainability` (2026-08-16)
* `Merge pull request #29 from APC-SoCIT/feat/revisions` (2026-08-13)
* `docs: replace outdated use case description with second revision PDF` (2026-08-13)
* `Merge pull request #28 from APC-SoCIT/feat/revisions` (2026-08-13)
* `feat: add 3rd revision of the use case diagram to documentation` (2026-08-13)
* `Merge pull request #26 from APC-SoCIT/feat/revisions` (2026-08-10)
* `docs: add first revision of the ADAPT iPaaS system context diagram` (2026-08-10)
* `Merge pull request #25 from APC-SoCIT/feat/revisions` (2026-08-10)
* `docs: update use case full description document to second revision` (2026-08-10)
* `Merge branch 'feat/revisions' of https://github.com/APC-SoCIT/APC-2026-2027-T1-IT241-Grp3-WAH4PCE-An-AI-Driven-Interoperability-Bridge-for-iHOMIS into feat/revisions` (2026-08-10)
* `docs: add second revision of use case diagram for MSYADD1` (2026-08-10)
* `Merge pull request #18 from APC-SoCIT/feat/revisions` (2026-08-09)
* `Implement code changes to enhance functionality and improve performance` (2026-08-09)
* `Merge pull request #17 from APC-SoCIT/main` (2026-08-09)
* `Merge pull request #9 from APC-SoCIT/feat/revisions` (2026-08-03)
* `Implement code changes to enhance functionality and improve performance` (2026-08-03)
* `Merge pull request #8 from APC-SoCIT/feat/organize-folder-structure` (2026-08-03)
* `Merge pull request #7 from APC-SoCIT/feat/organize-folder-structure` (2026-08-03)
* `Refactor code structure for improved readability and maintainability` (2026-08-03)
* `Add container and system context diagrams for WAH4PCE Interoperability Server` (2026-07-29)
* `Update README.md` (2026-07-27)

---

### 3. Rick Francis T. Cruz (GitHub: [crux091](https://github.com/crux091))
* **Core Role:** Business Analyst & Software Designer
* **Summary:** Responsible for analyzing project strategy and translating user needs into foundational technical frameworks and software components.
* **Key Responsibilities:**
  * **Requirements Engineering:** Writes comprehensive User Stories to capture end-user needs and guide the development phase.
  * **Component Architecture:** Designs the Component Diagram to map out the internal software structure and how different system parts wire together.
  * **Analytical Strategy:** Continues to frame the project's strategic direction based on user needs and system capabilities.

#### GitHub Commits
* `docs: add latest revisions for user stories, use case descriptions, and activity diagrams` (2026-10-10)
* `docs: add 8th revision of use case full description PDF` (2026-10-07)
* `docs: add 7th revision of activity diagrams and use case full description` (2026-10-04)
* `docs: add 6th revision PlantUML activity diagrams for iHOMIS, WAH, and WAH4PCE requests` (2026-09-26)
* `docs: add 5th revision activity diagrams for WAH4PCE interoperability workflows` (2026-09-26)
* `Refactor activity diagram and use case documentation for clarity and consistency` (2026-09-24)
* `Refactor code structure for improved readability and maintainability` (2026-09-24)
* `Merge pull request #68 from APC-SoCIT/feat/revisions` (2026-09-23)
* `updated the ERD 2nd revision` (2026-09-23)
* `Merge pull request #50 from APC-SoCIT/feat/revisions` (2026-09-23)
* `Merge branch 'feat/revisions' of https://github.com/APC-SoCIT/APC-2026-2027-T1-IT241-Grp3-WAH4PCE-An-AI-Driven-Interoperability-Bridge-for-iHOMIS into feat/revisions` (2026-09-23)
* `Refactor code structure for improved readability and maintainability` (2026-09-23)
* `Merge pull request #48 from APC-SoCIT/feat/revisions` (2026-09-10)
* `docs: updated the user stories` (2026-09-10)
* `Merge branch 'main' of https://github.com/APC-SoCIT/APC-2026-2027-T1-IT241-Grp3-WAH4PCE-An-AI-Driven-Interoperability-Bridge-for-iHOMIS` (2026-09-09)
* `Added the first revision user stories for msyadd` (2026-09-09)
* `Merge branch 'main' of https://github.com/APC-SoCIT/APC-2026-2027-T1-IT241-Grp3-WAH4PCE-An-AI-Driven-Interoperability-Bridge-for-iHOMIS` (2026-08-10)
* `Refactor ADAPT iPaaS component diagram for improved structure and clarity` (2026-08-10)
* `Merge branch 'main' of https://github.com/APC-SoCIT/APC-2026-2027-T1-IT241-Grp3-WAH4PCE-An-AI-Driven-Interoperability-Bridge-for-iHOMIS` (2026-08-06)
* `Refactor ADAPT iPaaS component diagram for improved clarity and structure` (2026-08-06)
* `Refactor ADAPT iPaaS system context diagram to component diagram with detailed components and relationships` (2026-07-30)
* `Add ADAPT iPaaS component diagram to documentation` (2026-07-30)

---

### 4. Marwin John G. Gonzales (GitHub: [lMarul](https://github.com/lMarul))
* **Core Role:** Project Coordinator & Documentation Support
* **Summary:** Manages the project's timeline, internal communications, and assists with administrative documentation.
* **Key Responsibilities:**
  * **Timeline Management:** Creates and maintains the project Gantt Chart to track team progress, deliverables, and deadlines.
  * **Administrative Tracking:** Drafts and organizes the Minutes of the Meeting (MOTM) to keep the team aligned on weekly goals and decisions.
  * **Documentation Support:** Assists in writing and organizing the main project documentation alongside Qelvin.

#### GitHub Commits
* `docs: added Group Meetings MOTMs from Sprint 1 - 3` (2026-10-10)
* `Add link for Meeting with Client 2` (2026-10-10)
* `Add links for MOTMs with Adviser 5 to 11` (2026-10-10)
* `docs: System Container Diagram - High Level - 4th Revision` (2026-10-10)
* `docs: renaming the Context Diagram Folder; System Context Diagram - 4th Revision` (2026-10-10)
* `docs: System Component Diagram - High Level - 4th Revision` (2026-10-10)
* `docs: System Container Diagram - Low Level - 3rd Revision` (2026-10-10)
* `docs: System Component Diagram - Low Level - UI Layer` (2026-10-10)
* `docs: System Component Diagram - Low Level - Core Services` (2026-10-10)
* `docs: System Component Diagram - Low Level - API Layer` (2026-10-10)
* `docs: system context diagram - 3rd revision` (2026-10-10)
* `docs: System Component Diagram (High Level) - 3rd Revision` (2026-10-10)
* `docs: System Container Diagram (High Level) - 3rd Revision` (2026-10-10)
* `docs: System Container Diagram (Low Level) - 2nd Revision` (2026-10-10)
* `docs: re-arranging container diagram folder` (2026-10-10)
* `docs: System Container Diagram - Low Level` (2026-10-10)
* `Refactor file structure for improved readability and maintainability` (2026-10-10)
* `Update README.md` (2026-10-10)
* `docs: System Component Diagram (High Level) - 2nd Revision` (2026-10-10)
* `Add meeting link for Client 1` (2026-08-24)
* `Add README for client meeting minutes` (2026-08-24)
* `Add link for MOTM with Adviser 1` (2026-08-24)
* `Create WordFiles.txt for adviser meeting links` (2026-08-24)
* `Add README for Meetings with Adviser` (2026-08-24)
* `Update paper version to indicate main branch` (2026-08-20)
* `Create README.md for documentation version control` (2026-08-20)
* `Uploading the PDF Version of the latest MSYADD1 paper` (2026-08-20)
* `Renamed major folders and files.` (2026-08-20)
* `Uploading the PDF Version of the MNTSDEV Final paper` (2026-08-20)
* `Add link to MNSTDEV final paper documentation` (2026-08-20)
* `Add paper title and link to Papers.txt` (2026-08-20)
* `Create Papers.txt` (2026-08-20)
* `Update README.md` (2026-07-27)

---

### Additional Contributor

#### 5. Manuel Sebastian Sanchez (GitHub: [seans888](https://github.com/seans888))
#### GitHub Commits
* `new` (2026-07-23)
