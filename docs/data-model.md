# Database model

```mermaid
erDiagram
  User ||--o{ Project : owns
  User ||--o{ ProjectMember : joins
  Project ||--o{ ProjectMember : grants
  Project ||--o| Room : contains
  Room ||--o{ FurnitureInstance : places
  FurnitureAsset ||--o{ FurnitureInstance : models
  Project ||--o{ ProjectRevision : records
  Project ||--o{ ProjectInvitation : invites
  User ||--o{ ProjectInvitation : creates
  Project ||--o{ Comment : receives
  User ||--o{ Comment : writes
  User ||--o{ Account : links
  User ||--o{ Session : has
```

`Project.scene` is the canonical versioned JSON snapshot used to restore a design. The current write transaction also updates `Room` and `FurnitureInstance` rows to support relational queries. Revisions retain their scene JSON. Project membership is unique per project/user pair; invitation tokens are stored as SHA-256 digests and expire after seven days.
