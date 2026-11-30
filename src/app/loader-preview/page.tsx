import LearningStudentLoader from '@/components/Editor3D/LearningStudentLoader';

export default function LoaderPreviewPage() {
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#f3f6fb', padding: 24 }}>
      <div style={{ width: 420 }}>
        <LearningStudentLoader />
      </div>
    </main>
  );
}
