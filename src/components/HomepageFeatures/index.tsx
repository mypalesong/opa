import type {ReactNode} from 'react';
import clsx from 'clsx';
import Heading from '@theme/Heading';
import styles from './styles.module.css';

type FeatureItem = {
  title: string;
  description: ReactNode;
  icon: string;
};

const FeatureList: FeatureItem[] = [
  {
    title: 'Policy as Code',
    icon: '📜',
    description: (
      <>
        정책을 코드로 작성하여 버전 관리, 테스트, 자동화가 가능합니다.
        Rego 언어를 사용하여 선언적으로 정책을 정의할 수 있습니다.
      </>
    ),
  },
  {
    title: '통합 정책 관리',
    icon: '🔗',
    description: (
      <>
        Kubernetes, API Gateway, 마이크로서비스 등 다양한 환경에서
        동일한 정책 엔진을 사용하여 일관된 정책을 적용할 수 있습니다.
      </>
    ),
  },
  {
    title: '고성능',
    icon: '⚡',
    description: (
      <>
        컴파일된 정책과 인메모리 데이터 저장으로 밀리초 이하의
        빠른 정책 평가가 가능합니다.
      </>
    ),
  },
  {
    title: 'CNCF 졸업 프로젝트',
    icon: '🎓',
    description: (
      <>
        Cloud Native Computing Foundation의 졸업 프로젝트로,
        프로덕션 환경에서 검증된 안정성을 제공합니다.
      </>
    ),
  },
  {
    title: '유연한 통합',
    icon: '🔌',
    description: (
      <>
        REST API, gRPC, 라이브러리 등 다양한 방식으로
        기존 시스템과 쉽게 통합할 수 있습니다.
      </>
    ),
  },
  {
    title: '테스트 지원',
    icon: '✅',
    description: (
      <>
        내장 테스트 프레임워크를 통해 정책을 CI/CD 파이프라인에서
        자동으로 테스트하고 검증할 수 있습니다.
      </>
    ),
  },
];

function Feature({title, icon, description}: FeatureItem) {
  return (
    <div className={clsx('col col--4')}>
      <div className="text--center padding-horiz--md">
        <div style={{fontSize: '3rem', marginBottom: '1rem'}}>{icon}</div>
        <Heading as="h3">{title}</Heading>
        <p>{description}</p>
      </div>
    </div>
  );
}

export default function HomepageFeatures(): ReactNode {
  return (
    <section className={styles.features}>
      <div className="container">
        <div className="row">
          {FeatureList.map((props, idx) => (
            <Feature key={idx} {...props} />
          ))}
        </div>
      </div>
    </section>
  );
}
