import { LightDetailsSection } from '../details/LightDetailsSection.jsx';
import { FieldMemoryScope } from '../details/worldSettingFieldMemory.js';
import { EnvironmentDetailsSection } from '../details/EnvironmentDetailsSection.jsx';
import { PrimitiveMeshDetailsSection } from '../details/PrimitiveMeshDetailsSection.jsx';
import { StaticMeshDetailsSection } from '../details/StaticMeshDetailsSection.jsx';
import { PlayerSpawnDetailsSection } from '../details/PlayerSpawnDetailsSection.jsx';
import { ParticleEmitterDetailsSection } from '../details/ParticleEmitterDetailsSection.jsx';
import { NpcCharacterDetailsSection } from '../details/NpcCharacterDetailsSection.jsx';

/** Light / env / mesh / spawn / particle / NPC Details blocks (keeps DetailsPanel under budget). */
export function DetailsActorEffectSections({
  light,
  environment,
  primitiveMesh,
  staticMesh,
  spawn,
  particleEmitter,
  npcCharacter,
  actorId,
  disabled,
  world,
  materials,
  updateSelectedLight,
  updateSelectedEnvironment,
  updateSelectedPrimitiveMesh,
  updateSelectedStaticMesh,
  updateSelectedPlayerSpawn,
  updateSelectedParticleEmitter,
  updateSelectedNpcCharacter,
}) {
  return (
    <>
      <FieldMemoryScope owner={`actor:${actorId}`}>
        {light && (
          <LightDetailsSection
            light={light}
            disabled={disabled}
            world={world}
            updateSelectedLight={updateSelectedLight}
          />
        )}
        {environment && (
          <EnvironmentDetailsSection
            environment={environment}
            actorId={actorId}
            disabled={disabled}
            world={world}
            updateSelectedEnvironment={updateSelectedEnvironment}
          />
        )}
      </FieldMemoryScope>
      {primitiveMesh && (
        <PrimitiveMeshDetailsSection
          primitiveMesh={primitiveMesh}
          disabled={disabled}
          materials={materials}
          updateSelectedPrimitiveMesh={updateSelectedPrimitiveMesh}
        />
      )}
      {staticMesh && (
        <StaticMeshDetailsSection
          staticMesh={staticMesh}
          actorId={actorId}
          disabled={disabled}
          materials={materials}
          updateSelectedStaticMesh={updateSelectedStaticMesh}
        />
      )}
      {spawn && (
        <PlayerSpawnDetailsSection
          spawn={spawn}
          actorId={actorId}
          disabled={disabled}
          updateSelectedPlayerSpawn={updateSelectedPlayerSpawn}
        />
      )}
      {particleEmitter && (
        <ParticleEmitterDetailsSection
          emitter={particleEmitter}
          disabled={disabled}
          updateSelectedParticleEmitter={updateSelectedParticleEmitter}
        />
      )}
      {npcCharacter && (
        <NpcCharacterDetailsSection
          npc={npcCharacter}
          actorId={actorId}
          disabled={disabled}
          materials={materials}
          updateSelectedNpcCharacter={updateSelectedNpcCharacter}
        />
      )}
    </>
  );
}
