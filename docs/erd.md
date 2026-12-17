# Database Schema (ERD)

Generated from all six active Mongoose models in `server/models/`: User, Community, Membership, Post, Comment, and Vote. Comments and votes are implemented collections, not planned placeholders.

```mermaid
erDiagram
    USERS {
        String username UK
        String email UK
        String passwordHash
        String avatarUrl
        String bio
        Date createdAt
        ObjectId _id PK
    }

    COMMUNITIES {
        String name UK
        String description
        String iconUrl
        String bannerUrl
        ObjectId creatorId FK "ref: User"
        Number memberCount
        ObjectId _id PK
        Date createdAt
    }

    MEMBERSHIPS {
        ObjectId userId FK "ref: User"
        ObjectId communityId FK "ref: Community"
        Date joinedAt
        ObjectId _id PK
    }

    POSTS {
        ObjectId communityId FK "ref: Community"
        ObjectId authorId FK "ref: User"
        String title
        String body
        Number score
        Number commentCount
        String summary_text
        Date summary_generatedAt
        String status
        Date editedAt
        ObjectId _id PK
        Date createdAt
        Date updatedAt
    }

    COMMENTS {
        ObjectId postId FK "ref: Post"
        ObjectId authorId FK "ref: User"
        ObjectId parentId FK "ref: Comment"
        String body
        String status
        Boolean isEdited
        Array upvotes
        Array downvotes
        Number voteScore
        Array reports
        ObjectId _id PK
        Date createdAt
        Date updatedAt
    }

    VOTES {
        ObjectId userId FK "ref: User"
        ObjectId postId FK "ref: Post"
        Number value
        ObjectId _id PK
        Date createdAt
    }

    USERS ||--o{ COMMUNITIES : "creates (creatorId)"
    USERS ||--o{ MEMBERSHIPS : "joins"
    COMMUNITIES ||--o{ MEMBERSHIPS : "has members"
    USERS ||--o{ POSTS : "authors"
    COMMUNITIES ||--o{ POSTS : "contains"
    POSTS ||--o{ COMMENTS : "has comments"
    USERS ||--o{ COMMENTS : "writes"
    COMMENTS ||--o{ COMMENTS : "replies to (parentId)"
    USERS ||--o{ VOTES : "casts"
    POSTS ||--o{ VOTES : "receives"
```

## Collections and Indexes

| Collection | Ownership | Indexes |
| --- | --- | --- |
| `users` | Implemented (Member 1) | unique(username:1); unique(email:1) |
| `communities` | Implemented (Member 2) | unique(name:1) |
| `memberships` | Implemented (Member 2) | unique(userId:1, communityId:1); (communityId:1) |
| `posts` | Implemented (Member 4) | (communityId:1, createdAt:-1, _id:-1); (communityId:1, score:-1, _id:-1); (authorId:1); (createdAt:-1, _id:-1); (score:-1, _id:-1); (title:text, body:text) |
| `comments` | Implemented (Member 3) | (parentId:1); (postId:1, createdAt:1) |
| `votes` | Implemented (Member 5) | unique(userId:1, postId:1); (postId:1) |
