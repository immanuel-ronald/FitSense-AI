import type { Unit } from "./profile";

export type MeasurementProfileRow = {
  user_id: string;
  preferred_unit: Unit;
  chest_cm: number | null;
  shoulder_cm: number | null;
  waist_cm: number | null;
  hip_cm: number | null;
  neck_cm: number | null;
  arm_length_cm: number | null;
  sleeve_length_cm: number | null;
  inseam_cm: number | null;
  height_cm: number | null;
  updated_at: string;
};

export type Database = {
  public: {
    Tables: {
      measurement_profiles: {
        Row: MeasurementProfileRow;
        Insert: MeasurementProfileRow;
        Update: Partial<MeasurementProfileRow>;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
