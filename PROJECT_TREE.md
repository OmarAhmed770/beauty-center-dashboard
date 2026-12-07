# Final Project Tree

Generated for the Phase 11 review. Generated/cache folders (`target`, `dist`, `node_modules`, `.tools`) are intentionally omitted.

```text
BeautyCenterManagementSystem/
├── .env.example
├── .gitignore
├── BACKUP_AND_RESTORE.md
├── LOCAL_NETWORK_DEPLOYMENT.md
├── PROJECT_TREE.md
├── README.md
├── README_BEFORE_CODING.md
├── RELEASE_CHECKLIST.md
├── SETUP_WINDOWS.md
├── docker-compose.yml
├── backend/
│   ├── .env.example
│   ├── pom.xml
│   └── src/
│       ├── main/
│       │   ├── java/com/omar/beautycenter/
│       │   │   ├── audit/
│       │   │   ├── auth/
│       │   │   ├── backup/
│       │   │   ├── catalog/
│       │   │   ├── closing/
│       │   │   ├── common/
│       │   │   ├── discount/
│       │   │   ├── employee/
│       │   │   ├── expense/
│       │   │   ├── payment/
│       │   │   ├── report/
│       │   │   ├── role/
│       │   │   ├── sales/
│       │   │   └── user/
│       │   └── resources/
│       │       ├── application.yml
│       │       └── db/migration/V1__...sql through V6__...sql
│       └── test/
│           ├── java/com/omar/beautycenter/
│           └── resources/application-test.yml
├── deployment/
│   └── windows/backend-environment.example.ps1
├── docs/
│   ├── BACKUP_RESTORE.md
│   ├── DEPLOYMENT_LAN.md
│   └── DEPLOYMENT_WINDOWS.md
└── frontend/
    ├── .env.example
    ├── .env.production.example
    ├── package.json
    ├── package-lock.json
    ├── vite.config.ts
    ├── tsconfig*.json
    └── src/
        ├── app/
        ├── components/
        ├── features/
        │   ├── backup/
        │   ├── catalog/
        │   ├── closing/
        │   ├── dashboard/
        │   ├── discounts/
        │   ├── employees/
        │   ├── expenses/
        │   ├── hair/
        │   ├── reports/
        │   └── sales/
        ├── lib/
        ├── pages/
        ├── test/
        ├── types/
        ├── App.tsx
        ├── index.css
        └── main.tsx
```

The full path inventory remains available through `rg --files` from the project root.
