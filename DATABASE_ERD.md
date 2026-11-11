# Database ERD (Current Design)

This is the logical ERD for the MongoDB/Mongoose models currently in `server/models`. It documents the existing design before normalization; it does not change the application schemas. MongoDB stores the relationships as ObjectId references, but does not enforce foreign keys.

```mermaid
erDiagram
    TENANT {
        ObjectId _id PK
        string firstName
        string lastName
        string email UK
        string phone
        string password
        string otp
        date otpExpires
        string resetTokenHash
        date resetTokenExpires
        date createdAt
        date updatedAt
    }
    BILLING {
        ObjectId _id PK
        ObjectId tenant FK
        date billingMonth
        number rentAmount
        array utilityCharges "embedded label and amount"
        date dueDate
        number gracePeriodDays
        number penaltyPerDay
        date cutOffDate
        string status "unpaid, paid, overdue"
        date createdAt
        date updatedAt
    }
    NOTIFICATION {
        ObjectId _id PK
        ObjectId tenant FK
        string type "reminder, billing, announcement"
        string title
        string message
        boolean isRead
        date createdAt
    }
    LANDLADY {
        ObjectId _id PK
        string fullName
        string email UK
        string phoneNumber
        string passwordHash
        string accountStatus
        date lastLoginAt
        date createdAt
        date updatedAt
    }
    TENANT_SESSION {
        ObjectId _id PK
        ObjectId tenantId FK
        string token
        string ipAddress
        string deviceInfo
        date expiresAt
        date loggedOutAt
        date createdAt
        date updatedAt
    }
    TENANT_LOGIN_ATTEMPT {
        ObjectId _id PK
        ObjectId tenantId FK "nullable"
        string identifierUsed
        string ipAddress
        boolean recaptchaPassed
        boolean isSuccessful
        string failureReason
        date attemptedAt
    }
    TENANT_VERIFICATION_CODE {
        ObjectId _id PK
        ObjectId tenantId FK
        string purpose "login, password_reset"
        string codeHash
        string channel "email, sms"
        date expiresAt
        boolean isUsed
        number attemptCount
        date createdAt
        date updatedAt
    }
    LANDLADY_SESSION {
        ObjectId _id PK
        ObjectId landladyId FK
        string token
        string ipAddress
        string deviceInfo
        date expiresAt
        date loggedOutAt
        date createdAt
        date updatedAt
    }
    LANDLADY_LOGIN_ATTEMPT {
        ObjectId _id PK
        ObjectId landladyId FK "nullable"
        string identifierUsed
        string ipAddress
        boolean recaptchaPassed
        boolean isSuccessful
        string failureReason
        date attemptedAt
    }
    LANDLADY_VERIFICATION_CODE {
        ObjectId _id PK
        ObjectId landladyId FK
        string codeHash
        date expiresAt
        boolean isUsed
        number attemptCount
        date createdAt
        date updatedAt
    }
    REVOKED_TOKEN {
        ObjectId _id PK
        string token UK
        date expiresAt "TTL index"
    }

    TENANT ||--o{ BILLING : has
    TENANT ||--o{ NOTIFICATION : receives
    TENANT ||--o{ TENANT_SESSION : opens
    TENANT o|--o{ TENANT_LOGIN_ATTEMPT : generates
    TENANT ||--o{ TENANT_VERIFICATION_CODE : receives
    LANDLADY ||--o{ LANDLADY_SESSION : opens
    LANDLADY o|--o{ LANDLADY_LOGIN_ATTEMPT : generates
    LANDLADY ||--o{ LANDLADY_VERIFICATION_CODE : receives
```

## MongoDB Notes

- `Billing.utilityCharges` is an embedded array of `{ label, amount }` subdocuments, not a separate collection.
- Tenant OTP and password-reset fields are currently embedded in `Tenant`; the separate verification-code model also exists for auth flows.
- `Landlady` explicitly uses the `admin` collection. Other collections use Mongoose's model-name pluralization.
- `RevokedToken` is standalone and has a TTL index on `expiresAt`.
- Password and code fields must contain hashes, never plaintext secrets.

## Dummy Data

The opt-in demo seed script is `server/seed/seedDummyData.js`. It inserts demo-only tenant, landlady, billing, and notification documents with stable IDs and leaves existing documents unchanged. Run it only against a disposable development database; it requires `ALLOW_DUMMY_SEED=true` and `MONGO_URI`.