---
sidebar_position: 3
---

# 데이터 필터링

OPA를 사용하여 사용자 권한에 따라 데이터를 필터링하는 방법을 설명합니다.

## 개요

데이터 필터링은 사용자가 볼 수 있는 데이터만 반환하도록 합니다. 이는 다음 두 가지 방식으로 구현할 수 있습니다:

1. **Post-filtering**: 전체 데이터를 가져온 후 OPA로 필터링
2. **Pre-filtering**: OPA가 생성한 조건을 데이터베이스 쿼리에 적용

## Post-filtering 방식

### 기본 필터링 정책

```rego
package data_filter

import input.user
import input.data

# 사용자가 볼 수 있는 문서만 필터링
visible_documents[doc] if {
    some doc in data
    can_view_document(user, doc)
}

can_view_document(user, doc) if {
    doc.visibility == "public"
}

can_view_document(user, doc) if {
    doc.owner == user.id
}

can_view_document(user, doc) if {
    user.role == "admin"
}

can_view_document(user, doc) if {
    doc.visibility == "team"
    doc.team_id == user.team_id
}

can_view_document(user, doc) if {
    doc.visibility == "private"
    user.id in doc.shared_with
}
```

### 사용 예시

```bash
# 입력 데이터
{
  "user": {
    "id": "user123",
    "role": "user",
    "team_id": "team-a"
  },
  "data": [
    {"id": "doc1", "title": "Public Doc", "visibility": "public"},
    {"id": "doc2", "title": "My Doc", "owner": "user123", "visibility": "private"},
    {"id": "doc3", "title": "Team Doc", "team_id": "team-a", "visibility": "team"},
    {"id": "doc4", "title": "Other Team", "team_id": "team-b", "visibility": "team"},
    {"id": "doc5", "title": "Shared", "visibility": "private", "shared_with": ["user123"]}
  ]
}

# 쿼리
opa eval -i input.json -d policy.rego "data.data_filter.visible_documents"

# 결과: doc1, doc2, doc3, doc5만 반환
```

## 필드 레벨 필터링

### 민감한 필드 마스킹

```rego
package field_filter

import input.user
import input.record

# 필드별 접근 권한 정의
field_permissions := {
    "email": ["admin", "self"],
    "phone": ["admin", "self"],
    "ssn": ["admin"],
    "salary": ["admin", "hr"],
    "address": ["admin", "self", "manager"]
}

# 사용자가 볼 수 있는 필드만 포함한 레코드 반환
filtered_record[field] := value if {
    some field, value in record
    can_view_field(user, field, record)
}

can_view_field(user, field, record) if {
    not field_permissions[field]
}

can_view_field(user, field, record) if {
    permissions := field_permissions[field]
    user.role in permissions
}

can_view_field(user, field, record) if {
    permissions := field_permissions[field]
    "self" in permissions
    record.id == user.id
}

can_view_field(user, field, record) if {
    permissions := field_permissions[field]
    "manager" in permissions
    user.id == record.manager_id
}

# 마스킹된 필드 목록
masked_fields[field] if {
    some field in object.keys(record)
    field_permissions[field]
    not can_view_field(user, field, record)
}
```

### 동적 마스킹

```rego
package dynamic_mask

import input.user
import input.record

# 필드 값 마스킹 규칙
mask_rules := {
    "email": mask_email,
    "phone": mask_phone,
    "ssn": mask_ssn,
    "credit_card": mask_credit_card
}

# 마스킹 적용
processed_record[field] := value if {
    some field, original in record
    value := apply_mask(user, field, original, record)
}

apply_mask(user, field, value, record) := value if {
    can_view_field(user, field, record)
}

apply_mask(user, field, value, record) := masked if {
    not can_view_field(user, field, record)
    mask_func := mask_rules[field]
    masked := mask_func(value)
}

apply_mask(user, field, value, record) := "***" if {
    not can_view_field(user, field, record)
    not mask_rules[field]
}

# 마스킹 함수들
mask_email(email) := masked if {
    parts := split(email, "@")
    name := parts[0]
    domain := parts[1]
    masked_name := concat("", [substring(name, 0, 2), "***"])
    masked := concat("@", [masked_name, domain])
}

mask_phone(phone) := masked if {
    len := count(phone)
    masked := concat("", ["***-***-", substring(phone, len - 4, 4)])
}

mask_ssn(ssn) := "***-**-****"

mask_credit_card(card) := masked if {
    len := count(card)
    masked := concat("", ["****-****-****-", substring(card, len - 4, 4)])
}
```

## 컬렉션 필터링

### 중첩 데이터 필터링

```rego
package nested_filter

import input.user

# 주문 내의 항목도 필터링
filter_orders(orders) := result if {
    result := [filtered |
        some order in orders
        can_view_order(user, order)
        filtered := filter_order_details(order)
    ]
}

can_view_order(user, order) if {
    order.customer_id == user.id
}

can_view_order(user, order) if {
    user.role in ["admin", "support"]
}

filter_order_details(order) := result if {
    result := {
        "id": order.id,
        "status": order.status,
        "total": order.total,
        "items": filter_items(order.items),
        "customer": filter_customer(order.customer)
    }
}

# 민감한 고객 정보 필터링
filter_customer(customer) := result if {
    user.role == "admin"
    result := customer
}

filter_customer(customer) := result if {
    user.role != "admin"
    result := {
        "name": customer.name,
        "id": customer.id
    }
}

filter_items(items) := result if {
    result := [item |
        some item in items
        item.status != "cancelled"
    ]
}
```

## Pre-filtering (SQL 조건 생성)

### SQL WHERE 절 생성

```rego
package sql_filter

import input.user

# 사용자 권한에 따른 SQL 조건 생성
sql_conditions := conditions if {
    user.role == "admin"
    conditions := "1=1"  # 모든 데이터
}

sql_conditions := conditions if {
    user.role == "manager"
    conditions := sprintf("(team_id = '%s' OR visibility = 'public')", [user.team_id])
}

sql_conditions := conditions if {
    user.role == "user"
    conditions := sprintf("(owner_id = '%s' OR visibility = 'public' OR '%s' = ANY(shared_with))",
                         [user.id, user.id])
}

# 전체 WHERE 절
where_clause := clause if {
    base_condition := sql_conditions
    additional := additional_conditions
    clause := concat(" AND ", [c | c := [base_condition, additional][_]; c != ""])
}

additional_conditions := condition if {
    input.filters.status
    condition := sprintf("status = '%s'", [input.filters.status])
}

additional_conditions := "" if {
    not input.filters.status
}
```

### MongoDB 쿼리 생성

```rego
package mongo_filter

import input.user

# MongoDB 쿼리 필터 생성
mongo_filter := filter if {
    user.role == "admin"
    filter := {}
}

mongo_filter := filter if {
    user.role == "manager"
    filter := {
        "$or": [
            {"team_id": user.team_id},
            {"visibility": "public"}
        ]
    }
}

mongo_filter := filter if {
    user.role == "user"
    filter := {
        "$or": [
            {"owner_id": user.id},
            {"visibility": "public"},
            {"shared_with": user.id}
        ]
    }
}

# 추가 필터 병합
final_filter := merged if {
    base := mongo_filter
    additional := input.query_filter
    merged := object.union(base, additional)
}
```

## 페이지네이션과 필터링

### 효율적인 페이지네이션

```rego
package paginated_filter

import input.user
import input.pagination

# 페이지네이션 정보
page_info := {
    "offset": offset,
    "limit": limit,
    "total_visible": count(all_visible_items)
}

offset := pagination.offset if {
    pagination.offset
}

offset := 0 if {
    not pagination.offset
}

limit := pagination.limit if {
    pagination.limit
    pagination.limit <= 100
}

limit := 100 if {
    pagination.limit
    pagination.limit > 100
}

limit := 20 if {
    not pagination.limit
}

# 모든 보이는 항목 (카운트용)
all_visible_items[item] if {
    some item in input.data
    is_visible(user, item)
}

# 페이지네이션 적용된 결과
paginated_result := result if {
    visible := [item | some item in input.data; is_visible(user, item)]
    sorted := sort_items(visible, input.sort)
    result := array.slice(sorted, offset, offset + limit)
}

is_visible(user, item) if {
    item.visibility == "public"
}

is_visible(user, item) if {
    item.owner == user.id
}

is_visible(user, item) if {
    user.role == "admin"
}

# 정렬 적용
sort_items(items, sort_config) := sorted if {
    sort_config.field
    sort_config.order == "asc"
    sorted := sort(items)
}

sort_items(items, sort_config) := items if {
    not sort_config.field
}
```

## 집계 데이터 필터링

### 통계 데이터 필터링

```rego
package stats_filter

import input.user

# 사용자가 볼 수 있는 데이터에 대한 통계
statistics := {
    "total_count": count(visible_records),
    "total_amount": sum([r.amount | some r in visible_records]),
    "average_amount": avg_amount,
    "by_status": status_breakdown
}

visible_records[record] if {
    some record in input.records
    can_view(user, record)
}

avg_amount := avg if {
    count(visible_records) > 0
    avg := sum([r.amount | some r in visible_records]) / count(visible_records)
}

avg_amount := 0 if {
    count(visible_records) == 0
}

status_breakdown[status] := count if {
    statuses := {r.status | some r in visible_records}
    some status in statuses
    count := count([r | some r in visible_records; r.status == status])
}

can_view(user, record) if {
    user.role == "admin"
}

can_view(user, record) if {
    record.department == user.department
}
```

## API 통합 예제

### Node.js 통합

```javascript
const axios = require('axios');

const OPA_URL = 'http://localhost:8181';

class DataFilter {
  constructor(user) {
    this.user = user;
  }

  async filterDocuments(documents) {
    const response = await axios.post(
      `${OPA_URL}/v1/data/data_filter/visible_documents`,
      {
        input: {
          user: this.user,
          data: documents
        }
      }
    );
    return response.data.result;
  }

  async filterRecord(record) {
    const response = await axios.post(
      `${OPA_URL}/v1/data/field_filter/filtered_record`,
      {
        input: {
          user: this.user,
          record: record
        }
      }
    );
    return response.data.result;
  }

  async getSQLConditions() {
    const response = await axios.post(
      `${OPA_URL}/v1/data/sql_filter/where_clause`,
      {
        input: {
          user: this.user
        }
      }
    );
    return response.data.result;
  }

  async getMongoFilter() {
    const response = await axios.post(
      `${OPA_URL}/v1/data/mongo_filter/final_filter`,
      {
        input: {
          user: this.user
        }
      }
    );
    return response.data.result;
  }
}

// 사용 예시
async function getDocuments(req, res) {
  const filter = new DataFilter(req.user);

  // 방법 1: Post-filtering
  const allDocs = await db.documents.find({});
  const visibleDocs = await filter.filterDocuments(allDocs);

  // 방법 2: Pre-filtering (더 효율적)
  const mongoFilter = await filter.getMongoFilter();
  const filteredDocs = await db.documents.find(mongoFilter);

  res.json(filteredDocs);
}
```

### Python 통합

```python
import requests
from typing import List, Dict, Any

class DataFilter:
    def __init__(self, user: Dict, opa_url: str = "http://localhost:8181"):
        self.user = user
        self.opa_url = opa_url

    def filter_documents(self, documents: List[Dict]) -> List[Dict]:
        response = requests.post(
            f"{self.opa_url}/v1/data/data_filter/visible_documents",
            json={"input": {"user": self.user, "data": documents}}
        )
        return response.json().get("result", [])

    def filter_record(self, record: Dict) -> Dict:
        response = requests.post(
            f"{self.opa_url}/v1/data/field_filter/filtered_record",
            json={"input": {"user": self.user, "record": record}}
        )
        return response.json().get("result", {})

    def get_sql_conditions(self) -> str:
        response = requests.post(
            f"{self.opa_url}/v1/data/sql_filter/where_clause",
            json={"input": {"user": self.user}}
        )
        return response.json().get("result", "1=0")

    def get_mongo_filter(self) -> Dict:
        response = requests.post(
            f"{self.opa_url}/v1/data/mongo_filter/final_filter",
            json={"input": {"user": self.user}}
        )
        return response.json().get("result", {})


# 사용 예시
def get_documents(user):
    filter = DataFilter(user)

    # SQL 사용 시
    conditions = filter.get_sql_conditions()
    query = f"SELECT * FROM documents WHERE {conditions}"
    # db.execute(query)

    # MongoDB 사용 시
    mongo_filter = filter.get_mongo_filter()
    # db.documents.find(mongo_filter)
```

## 성능 최적화

### 캐싱 전략

```rego
package cached_filter

# 역할별 기본 필터 캐싱
role_filters := {
    "admin": {"visibility": {"$exists": true}},
    "manager": {"$or": [{"visibility": "public"}, {"team_visible": true}]},
    "user": {"visibility": "public"}
}

# 사용자별 추가 조건만 동적 생성
user_specific_filter := filter if {
    base := role_filters[input.user.role]
    user_condition := {"$or": [base, {"owner_id": input.user.id}]}
    filter := user_condition
}
```

### 부분 평가 사용

```bash
# 정책을 부분 평가하여 최적화된 쿼리 생성
opa compile --partial --format json \
  -d policy.rego \
  -u input.user \
  'data.sql_filter.sql_conditions'
```

이 가이드에서는 OPA를 사용하여 데이터를 효과적으로 필터링하는 다양한 방법을 살펴보았습니다. 실제 환경에서는 데이터 규모와 성능 요구사항에 따라 적절한 방식을 선택하세요.
