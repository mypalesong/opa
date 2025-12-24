---
sidebar_position: 1
---

# Kubernetes 통합

OPA는 Kubernetes에서 Admission Controller로 동작하여 리소스 생성, 수정, 삭제 요청에 대한 정책을 적용할 수 있습니다.

## 개요

```text
┌──────────────────────────────────────────────────────────────────┐
│                         Kubernetes Cluster                       │
│                                                                  │
│   ┌─────────────┐    ┌─────────────┐    ┌─────────────────────┐ │
│   │   kubectl   │───▶│  API Server │───▶│ Admission Controller│ │
│   │             │    │             │    │    (OPA/Gatekeeper) │ │
│   └─────────────┘    └─────────────┘    └─────────────────────┘ │
│                                                  │               │
│                                                  ▼               │
│                                          ┌─────────────┐        │
│                                          │   Policy    │        │
│                                          │   (Rego)    │        │
│                                          └─────────────┘        │
└──────────────────────────────────────────────────────────────────┘
```

## Gatekeeper 설치

Gatekeeper는 Kubernetes 네이티브 방식으로 OPA를 사용하는 프로젝트입니다.

### 기본 설치

```bash
# Gatekeeper 배포
kubectl apply -f https://raw.githubusercontent.com/open-policy-agent/gatekeeper/v3.14.0/deploy/gatekeeper.yaml

# 설치 확인
kubectl get pods -n gatekeeper-system
```

### Helm으로 설치

```bash
# Helm repo 추가
helm repo add gatekeeper https://open-policy-agent.github.io/gatekeeper/charts
helm repo update

# 설치
helm install gatekeeper gatekeeper/gatekeeper \
  --namespace gatekeeper-system \
  --create-namespace

# 커스텀 설정으로 설치
helm install gatekeeper gatekeeper/gatekeeper \
  --namespace gatekeeper-system \
  --create-namespace \
  --set replicas=3 \
  --set auditInterval=60
```

## Constraint Templates

Constraint Template은 재사용 가능한 정책 템플릿을 정의합니다.

### 필수 레이블 검사

```yaml
# templates/k8srequiredlabels.yaml
apiVersion: templates.gatekeeper.sh/v1
kind: ConstraintTemplate
metadata:
  name: k8srequiredlabels
spec:
  crd:
    spec:
      names:
        kind: K8sRequiredLabels
      validation:
        openAPIV3Schema:
          type: object
          properties:
            labels:
              type: array
              items:
                type: string
  targets:
    - target: admission.k8s.gatekeeper.sh
      rego: |
        package k8srequiredlabels

        violation[{"msg": msg}] {
          provided := {label | input.review.object.metadata.labels[label]}
          required := {label | label := input.parameters.labels[_]}
          missing := required - provided
          count(missing) > 0
          msg := sprintf("Missing required labels: %v", [missing])
        }
```

### Constraint 적용

```yaml
# constraints/require-app-label.yaml
apiVersion: constraints.gatekeeper.sh/v1beta1
kind: K8sRequiredLabels
metadata:
  name: require-app-label
spec:
  match:
    kinds:
      - apiGroups: [""]
        kinds: ["Pod"]
      - apiGroups: ["apps"]
        kinds: ["Deployment", "StatefulSet"]
    namespaces:
      - production
      - staging
  parameters:
    labels:
      - "app"
      - "owner"
```

## 일반적인 정책 예제

### 1. 이미지 레지스트리 제한

```yaml
apiVersion: templates.gatekeeper.sh/v1
kind: ConstraintTemplate
metadata:
  name: k8sallowedrepos
spec:
  crd:
    spec:
      names:
        kind: K8sAllowedRepos
      validation:
        openAPIV3Schema:
          type: object
          properties:
            repos:
              type: array
              items:
                type: string
  targets:
    - target: admission.k8s.gatekeeper.sh
      rego: |
        package k8sallowedrepos

        violation[{"msg": msg}] {
          container := input.review.object.spec.containers[_]
          not strings.any_prefix_match(container.image, input.parameters.repos)
          msg := sprintf("Container '%s' uses image '%s' from unauthorized registry", [container.name, container.image])
        }

        violation[{"msg": msg}] {
          container := input.review.object.spec.initContainers[_]
          not strings.any_prefix_match(container.image, input.parameters.repos)
          msg := sprintf("Init container '%s' uses image '%s' from unauthorized registry", [container.name, container.image])
        }
```

```yaml
# 적용
apiVersion: constraints.gatekeeper.sh/v1beta1
kind: K8sAllowedRepos
metadata:
  name: allowed-repos
spec:
  match:
    kinds:
      - apiGroups: [""]
        kinds: ["Pod"]
  parameters:
    repos:
      - "gcr.io/my-project/"
      - "docker.io/library/"
      - "registry.k8s.io/"
```

### 2. 리소스 제한 필수화

```yaml
apiVersion: templates.gatekeeper.sh/v1
kind: ConstraintTemplate
metadata:
  name: k8srequireresources
spec:
  crd:
    spec:
      names:
        kind: K8sRequireResources
  targets:
    - target: admission.k8s.gatekeeper.sh
      rego: |
        package k8srequireresources

        violation[{"msg": msg}] {
          container := input.review.object.spec.containers[_]
          not container.resources.limits.cpu
          msg := sprintf("Container '%s' must have CPU limit", [container.name])
        }

        violation[{"msg": msg}] {
          container := input.review.object.spec.containers[_]
          not container.resources.limits.memory
          msg := sprintf("Container '%s' must have memory limit", [container.name])
        }

        violation[{"msg": msg}] {
          container := input.review.object.spec.containers[_]
          not container.resources.requests.cpu
          msg := sprintf("Container '%s' must have CPU request", [container.name])
        }

        violation[{"msg": msg}] {
          container := input.review.object.spec.containers[_]
          not container.resources.requests.memory
          msg := sprintf("Container '%s' must have memory request", [container.name])
        }
```

### 3. 권한 상승 금지

```yaml
apiVersion: templates.gatekeeper.sh/v1
kind: ConstraintTemplate
metadata:
  name: k8spspprivilegedcontainer
spec:
  crd:
    spec:
      names:
        kind: K8sPSPPrivilegedContainer
  targets:
    - target: admission.k8s.gatekeeper.sh
      rego: |
        package k8spspprivileged

        violation[{"msg": msg}] {
          container := input.review.object.spec.containers[_]
          container.securityContext.privileged == true
          msg := sprintf("Privileged container not allowed: %s", [container.name])
        }

        violation[{"msg": msg}] {
          container := input.review.object.spec.initContainers[_]
          container.securityContext.privileged == true
          msg := sprintf("Privileged init container not allowed: %s", [container.name])
        }
```

### 4. Ingress 호스트 중복 방지

```yaml
apiVersion: templates.gatekeeper.sh/v1
kind: ConstraintTemplate
metadata:
  name: k8suniqueingresshost
spec:
  crd:
    spec:
      names:
        kind: K8sUniqueIngressHost
  targets:
    - target: admission.k8s.gatekeeper.sh
      rego: |
        package k8suniqueingresshost

        violation[{"msg": msg}] {
          input.review.kind.kind == "Ingress"
          host := input.review.object.spec.rules[_].host

          # 기존 Ingress에서 호스트 확인
          other := data.inventory.namespace[ns][otherapiversion]["Ingress"][name]
          other.metadata.name != input.review.object.metadata.name
          other_host := other.spec.rules[_].host
          host == other_host

          msg := sprintf("Ingress host '%s' is already used by %s/%s", [host, ns, name])
        }
```

## Mutation (변환)

Gatekeeper는 리소스를 자동으로 수정할 수도 있습니다.

### 기본 레이블 추가

```yaml
apiVersion: mutations.gatekeeper.sh/v1
kind: Assign
metadata:
  name: add-team-label
spec:
  applyTo:
    - groups: [""]
      kinds: ["Pod"]
      versions: ["v1"]
  match:
    scope: Namespaced
    kinds:
      - apiGroups: ["*"]
        kinds: ["Pod"]
    namespaceSelector:
      matchLabels:
        team: backend
  location: "metadata.labels.team"
  parameters:
    assign:
      value: "backend"
```

### 기본 보안 컨텍스트 설정

```yaml
apiVersion: mutations.gatekeeper.sh/v1
kind: Assign
metadata:
  name: default-security-context
spec:
  applyTo:
    - groups: [""]
      kinds: ["Pod"]
      versions: ["v1"]
  match:
    scope: Namespaced
  location: "spec.securityContext.runAsNonRoot"
  parameters:
    assign:
      value: true
```

## 감사 (Audit)

Gatekeeper는 기존 리소스에 대해서도 정책 위반을 감사합니다.

### 위반 사항 확인

```bash
# 모든 위반 사항 확인
kubectl get constraints -o json | jq '.items[].status.violations'

# 특정 Constraint 위반 확인
kubectl get k8srequiredlabels require-app-label -o yaml
```

### 감사 결과 예시

```yaml
status:
  auditTimestamp: "2024-01-15T10:00:00Z"
  totalViolations: 3
  violations:
    - enforcementAction: deny
      kind: Deployment
      message: 'Missing required labels: {"owner"}'
      name: nginx-deployment
      namespace: default
```

## 디버깅

### 로그 확인

```bash
# Controller 로그
kubectl logs -n gatekeeper-system deployment/gatekeeper-controller-manager

# Audit 로그
kubectl logs -n gatekeeper-system deployment/gatekeeper-audit
```

### Dry-run 테스트

```bash
# 정책 적용 전 테스트
kubectl apply -f pod.yaml --dry-run=server
```

### 정책 비활성화

```yaml
# Constraint에서 enforcement 변경
apiVersion: constraints.gatekeeper.sh/v1beta1
kind: K8sRequiredLabels
metadata:
  name: require-app-label
spec:
  enforcementAction: warn  # deny 대신 warn
  # ...
```

## 모범 사례

### 1. 점진적 적용

```yaml
# 1단계: warn 모드로 시작
spec:
  enforcementAction: warn

# 2단계: 위반 사항 수정 후 deny로 변경
spec:
  enforcementAction: deny
```

### 2. 네임스페이스 제외

```yaml
spec:
  match:
    excludedNamespaces:
      - kube-system
      - gatekeeper-system
```

### 3. 정책 테스트

```bash
# gator 도구로 로컬 테스트
gator test --filename=policies/ --filename=examples/
```

## 다음 단계

- [API 통합](./api) - REST API와 OPA 연동
- [Envoy 통합](./envoy) - 서비스 메시에서 OPA 사용
