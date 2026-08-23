import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { AudioPlantController } from '../../app/AudioPlantController'
import type { PlantMind } from '../../types/plant'
import type { VisualSettings } from '../../types/visual'
import { hashString, mulberry32 } from '../../utils/random'
import { MassTeraLeaf } from './MassTeraLeaf'

interface MonsteraNode { position: THREE.Vector3; petioleCurve: THREE.CatmullRomCurve3; rootCurve?: THREE.CatmullRomCurve3; leafPosition: [number,number,number]; leafRotation: [number,number,number]; width:number; maturity:number }

function buildMonstera(plant: PlantMind) {
  const random = mulberry32(hashString(`${plant.genome.seed}:deliciosa:${plant.phenotype.revision}`))
  const historyMaturity = Math.min(1, plant.audioSeconds / 180000 + plant.phenotype.nodes.length / 75)
  const nodeCount = Math.max(7, Math.min(15, 7 + Math.floor(plant.phenotype.nodes.length / 4) + Math.floor(historyMaturity * 4)))
  const vinePoints = Array.from({ length: nodeCount }, (_, i) => { const t=i/Math.max(1,nodeCount-1); return new THREE.Vector3(Math.sin(t*3.4)*.17+t*.12,-1.22+t*2.35,Math.cos(t*2.6)*.08) })
  const vine = new THREE.CatmullRomCurve3(vinePoints)
  const nodes: MonsteraNode[] = vinePoints.map((position,index) => {
    const progression=index/Math.max(1,nodeCount-1); const maturity=Math.min(1,progression*.86+historyMaturity*.34); const angle=index*2.399963+(random()-.5)*.22
    const petioleLength=.42+maturity*.72+random()*.12; const direction=new THREE.Vector3(Math.cos(angle),.12+maturity*.18,Math.sin(angle)*.68).normalize(); const leafEnd=position.clone().add(direction.clone().multiplyScalar(petioleLength))
    const petioleCurve=new THREE.CatmullRomCurve3([position.clone(),position.clone().add(direction.clone().multiplyScalar(petioleLength*.34)).add(new THREE.Vector3(0,.08,0)),position.clone().add(direction.clone().multiplyScalar(petioleLength*.76)).add(new THREE.Vector3(0,.04,0)),leafEnd])
    let rootCurve: THREE.CatmullRomCurve3|undefined
    if(index<nodeCount-2&&index%2===0){const a=angle+Math.PI*.82;const length=.35+(1-progression)*.72+random()*.22;rootCurve=new THREE.CatmullRomCurve3([position.clone().add(new THREE.Vector3(Math.cos(a)*.04,-.02,Math.sin(a)*.04)),position.clone().add(new THREE.Vector3(Math.cos(a)*.16,-.18,Math.sin(a)*.14)),position.clone().add(new THREE.Vector3(Math.cos(a)*.23,-length*.62,Math.sin(a)*.19)),new THREE.Vector3(position.x+Math.cos(a)*.31,Math.max(-1.38,position.y-length),position.z+Math.sin(a)*.25)])}
    return {position,petioleCurve,rootCurve,leafPosition:leafEnd.toArray() as [number,number,number],leafRotation:[-.42+maturity*.12+(random()-.5)*.16,-angle+Math.PI/2,(random()-.5)*.16],width:.28+progression*.32+maturity*.18,maturity}
  })
  return {vine,nodes}
}

function Inflorescence({position}:{position:THREE.Vector3}){
  const spathe=useMemo(()=>{const s=new THREE.Shape();s.moveTo(0,-.42);s.bezierCurveTo(-.28,-.2,-.34,.34,-.06,.65);s.bezierCurveTo(.18,.38,.22,-.14,0,-.42);const g=new THREE.ExtrudeGeometry(s,{depth:.035,bevelEnabled:true,bevelSize:.012,bevelThickness:.01,bevelSegments:2,curveSegments:12});for(let i=0;i<g.attributes.position.count;i++){const x=g.attributes.position.getX(i);g.attributes.position.setZ(i,g.attributes.position.getZ(i)+x*x*.36)}g.computeVertexNormals();return g},[])
  return <group position={position} scale={.42} rotation={[0,-.35,-.12]}><mesh castShadow geometry={spathe}><meshPhysicalMaterial color="#e6dfc6" roughness={.42} clearcoat={.18} side={THREE.DoubleSide}/></mesh><mesh position={[0,.08,.09]}><capsuleGeometry args={[.065,.46,8,12]}/><meshStandardMaterial color="#d8d2a7" roughness={.68}/></mesh></group>
}

export function MassTeraOrganism({plant,controller,settings,displayScale}:{plant:PlantMind;controller:AudioPlantController;settings:VisualSettings;displayScale:number}){
  const group=useRef<THREE.Group>(null);const anatomy=useMemo(()=>buildMonstera(plant),[plant.genome.seed,plant.phenotype.revision,plant.phenotype.nodes.length,plant.audioSeconds]);const flowers=plant.phenotype.nodes.filter(n=>n.organType==='flower').length
  useFrame(({clock})=>{const r=controller.getReactive();if(group.current){group.current.rotation.z=Math.sin(clock.elapsedTime*.17)*.006*settings.motion+r.displacement*.008;group.current.position.y=-.04+r.pulse*.018*settings.reactivity}})
  return <group ref={group} scale={displayScale*.88}><mesh castShadow><tubeGeometry args={[anatomy.vine,64,.075,14,false]}/><meshPhysicalMaterial color="#426b3d" roughness={.5} clearcoat={.18}/></mesh>{anatomy.nodes.map((n,index)=><group key={index}><mesh castShadow position={n.position} scale={[.105,.075,.105]}><sphereGeometry args={[1,12,8]}/><meshStandardMaterial color="#527746" roughness={.58}/></mesh><mesh castShadow><tubeGeometry args={[n.petioleCurve,30,.026+n.maturity*.014,10,false]}/><meshPhysicalMaterial color="#477947" roughness={.43} clearcoat={.14}/></mesh><MassTeraLeaf index={index} position={n.leafPosition} rotation={n.leafRotation} width={n.width} maturity={n.maturity} controller={controller} settings={settings}/>{n.rootCurve&&<mesh castShadow><tubeGeometry args={[n.rootCurve,24,.018+(1-n.maturity)*.008,8,false]}/><meshStandardMaterial color="#705a3d" roughness={.82}/></mesh>}</group>)}{flowers>0&&<Inflorescence position={anatomy.nodes[Math.max(0,anatomy.nodes.length-3)].position.clone().add(new THREE.Vector3(.18,.12,.1))}/>}</group>
}
