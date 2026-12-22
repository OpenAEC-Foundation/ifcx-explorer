import type { Node } from "./project";

/**
 * What IFC itself calls an element: every class below IfcElement in IFC4.3 ADD2, IFC4 and IFC2x3
 * that is not abstract. Left out are IfcVirtualElement and the features (IfcFeatureElement), such
 * as an opening or a recess: they have no shape of their own, but change that of an element.
 * Projects, sites, buildings, storeys, spaces, grids, annotations, groups and types are no elements.
 */
const elementClasses = new Set(`
IfcActuator IfcAirTerminal IfcAirTerminalBox IfcAirToAirHeatRecovery IfcAlarm
IfcAudioVisualAppliance IfcBeam IfcBeamStandardCase IfcBearing IfcBoiler IfcBorehole
IfcBuildingElementPart IfcBuildingElementProxy IfcBuiltElement IfcBurner IfcCableCarrierFitting
IfcCableCarrierSegment IfcCableFitting IfcCableSegment IfcCaissonFoundation IfcChiller
IfcChimney IfcCivilElement IfcCoil IfcColumn IfcColumnStandardCase IfcCommunicationsAppliance
IfcCompressor IfcCondenser IfcController IfcConveyorSegment IfcCooledBeam IfcCoolingTower
IfcCourse IfcCovering IfcCurtainWall IfcDamper IfcDeepFoundation IfcDiscreteAccessory
IfcDistributionBoard IfcDistributionChamberElement IfcDistributionControlElement
IfcDistributionElement IfcDistributionFlowElement IfcDoor IfcDoorStandardCase IfcDuctFitting
IfcDuctSegment IfcDuctSilencer IfcEarthworksElement IfcEarthworksFill IfcElectricAppliance
IfcElectricDistributionBoard IfcElectricDistributionPoint IfcElectricFlowStorageDevice
IfcElectricFlowTreatmentDevice IfcElectricGenerator IfcElectricMotor IfcElectricTimeControl
IfcElectricalElement IfcElementAssembly IfcEnergyConversionDevice IfcEngine IfcEquipmentElement
IfcEvaporativeCooler IfcEvaporator IfcFan IfcFastener IfcFilter IfcFireSuppressionTerminal
IfcFlowController IfcFlowFitting IfcFlowInstrument IfcFlowMeter IfcFlowMovingDevice
IfcFlowSegment IfcFlowStorageDevice IfcFlowTerminal IfcFlowTreatmentDevice IfcFooting
IfcFurnishingElement IfcFurniture IfcGeographicElement IfcGeomodel IfcGeoslice
IfcGeotechnicalStratum IfcHeatExchanger IfcHumidifier IfcImpactProtectionDevice IfcInterceptor
IfcJunctionBox IfcKerb IfcLamp IfcLightFixture IfcLiquidTerminal IfcMechanicalFastener
IfcMedicalDevice IfcMember IfcMemberStandardCase IfcMobileTelecommunicationsAppliance
IfcMooringDevice IfcMotorConnection IfcNavigationElement IfcOutlet IfcPavement IfcPile
IfcPipeFitting IfcPipeSegment IfcPlate IfcPlateStandardCase IfcProtectiveDevice
IfcProtectiveDeviceTrippingUnit IfcPump IfcRail IfcRailing IfcRamp IfcRampFlight
IfcReinforcedSoil IfcReinforcingBar IfcReinforcingMesh IfcRoof IfcSanitaryTerminal IfcSensor
IfcShadingDevice IfcSign IfcSignal IfcSlab IfcSlabElementedCase IfcSlabStandardCase
IfcSolarDevice IfcSpaceHeater IfcStackTerminal IfcStair IfcStairFlight IfcSwitchingDevice
IfcSystemFurnitureElement IfcTank IfcTendon IfcTendonAnchor IfcTendonConduit IfcTrackElement
IfcTransformer IfcTransportElement IfcTubeBundle IfcUnitaryControlElement IfcUnitaryEquipment
IfcValve IfcVehicle IfcVibrationDamper IfcVibrationIsolator IfcWall IfcWallElementedCase
IfcWallStandardCase IfcWasteTerminal IfcWindow IfcWindowStandardCase
`.trim().split(/\s+/));

/** Products inside an element whose shape is not part of it: a hole, a room, a note. */
const separateClasses = new Set([
  "IfcOpeningElement", "IfcOpeningStandardCase", "IfcVoidingFeature", "IfcVirtualElement",
  "IfcSpace", "IfcAnnotation", "IfcGrid",
]);

export const ifcClass = (node: Node | undefined): string | undefined =>
  node?.attributes["bsi::ifc::class"]?.code;
export const isElementClass = (code: string | undefined): boolean => elementClasses.has(code!);
export const standsApart = (code: string | undefined): boolean => separateClasses.has(code!);
