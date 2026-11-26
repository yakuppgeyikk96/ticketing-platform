# ER diyagramı

```mermaid
erDiagram
  users {
    uuid id PK
    text email
    text password_hash
    text full_name
    timestamptz email_verified_at
    timestamptz deleted_at
    text locale
  }

  organizations {
    uuid id PK
    text name
    text slug
  }

  organization_members {
    uuid user_id PK, FK
    uuid organization_id PK, FK
    text role
  }

  sessions {
    uuid id PK
    uuid user_id FK
    text token_hash
    timestamptz expires_at
    timestamptz revoked_at
  }

  venues {
    uuid id PK
    uuid organization_id FK
    text name
    text slug
    text timezone
    int capacity
  }

  spaces {
    uuid id PK
    uuid organization_id FK
    uuid venue_id FK
    text name
    text slug
    int capacity
  }

  space_layouts {
    uuid id PK
    uuid organization_id FK
    uuid space_id FK
    text name
  }

  space_layout_versions {
    uuid id PK
    uuid organization_id FK
    uuid layout_id FK
    int version
    text status
    int width
    int height
    jsonb document
    int revision
  }

  events {
    uuid id PK
    uuid organization_id FK
    text title
    text slug
    text status
  }

  occurrences {
    uuid id PK
    uuid organization_id FK
    uuid event_id FK
    uuid space_id FK
    timestamptz starts_at
    timestamptz ends_at
    text status
  }

  outbox {
    uuid id PK
    text type
    jsonb payload
    int attempts
    timestamptz next_attempt_at
    timestamptz locked_at
    timestamptz processed_at
  }

  %% users N-N organizations, bridged by organization_members
  users ||--o{ organization_members : "is member of (1-N)"
  organizations ||--o{ organization_members : "has members (1-N)"
  users ||--o{ sessions : "opens (1-N)"

  organizations ||--o{ venues : "owns (1-N)"
  organizations ||--o{ events : "organizes (1-N)"
  events ||--o{ occurrences : "has (1-N)"
  venues ||--o{ spaces : "contains (1-N)"
  spaces ||--o{ occurrences : "hosts (1-N)"
  spaces ||--o{ space_layouts : "is drawn as (1-N)"
  space_layouts ||--o{ space_layout_versions : "has versions (1-N)"
  %% outbox has no foreign keys: the worker's queue, not tenant data
```
