import IMG_FRESH from '../assets/images/landing_fresh_groceries_1798398842115.jpg';
import IMG_APPLIANCES from '../assets/images/fresh_kitchen_appliances_1798463214133.jpg';
import IMG_COOKWARE from '../assets/images/fresh_cookware_tableware_1798463214955.jpg';
import IMG_PANTRY from '../assets/images/fresh_meat_pantry_1798463217491.jpg';
import IMG_ESPRESSO from '../assets/images/product_espresso_machine_1798393066179.jpg';
import IMG_CHAIR from '../assets/images/product_lounge_chair_1798393065812.jpg';
import IMG_FOOD from '../assets/images/landing_food_dining_1798398842047.jpg';
import IMG_INTERIOR from '../assets/images/food_restaurant_interior_1798463215161.jpg';
import IMG_ATELIER from '../assets/images/landing_elite_atelier_1798398842182.jpg';
import IMG_WORKSPACE from '../assets/images/welcome_lifestyle_workspace_1798446961464.jpg';

// Unique product-specific images (eliminates coffee-machine repetition)
import IMG_REFRIGERATOR from '../assets/images/grocery_refrigerator_1798464609598.jpg';
import IMG_DISHWASHER from '../assets/images/grocery_dishwasher_1798464607904.jpg';
import IMG_KETTLE from '../assets/images/grocery_electric_kettle_1798464608306.jpg';
import IMG_STAND_MIXER from '../assets/images/grocery_stand_mixer_1798464608905.jpg';
import IMG_AIR_FRYER from '../assets/images/grocery_air_fryer_1798464609900.jpg';
import IMG_INDUCTION from '../assets/images/grocery_induction_hob_1798464609728.jpg';
import IMG_CHICKEN from '../assets/images/grocery_fresh_chicken_1798464626743.jpg';
import IMG_BEEF from '../assets/images/grocery_beef_mince_1798464627525.jpg';
import IMG_SALMON from '../assets/images/grocery_salmon_fillet_1798464627657.jpg';
import IMG_BUTTER from '../assets/images/grocery_cultured_butter_1798464629626.jpg';
import IMG_OLIVE_OIL from '../assets/images/grocery_olive_oil_1798464627759.jpg';
import IMG_KNIFE_BLOCK from '../assets/images/grocery_knife_block_1798464629427.jpg';
import IMG_STONEWARE from '../assets/images/grocery_stoneware_set_1798464648086.jpg';
import IMG_CLEANING from '../assets/images/grocery_cleaning_kit_1798464648068.jpg';
import IMG_STOOL from '../assets/images/grocery_counter_stool_1798464648300.jpg';
import IMG_SMART_SCALE from '../assets/images/grocery_smart_scale_1798464648460.jpg';
import IMG_SPICES_TEA from '../assets/images/grocery_spices_tea_1798466517182.jpg';
import IMG_DAIRY_MILK from '../assets/images/grocery_dairy_milk_1798466517249.jpg';
import IMG_BEVERAGES from '../assets/images/grocery_beverages_juice_1798466517882.jpg';
import IMG_RICE_GRAINS from '../assets/images/grocery_rice_grains_1798466517875.jpg';
import IMG_PERSONAL_CARE from '../assets/images/grocery_personal_care_1798466517786.jpg';

const MEDIA_MAP: Record<string, string> = {
  '/src/assets/images/landing_fresh_groceries_1798398842115.jpg': IMG_FRESH,
  '/src/assets/images/fresh_kitchen_appliances_1798463214133.jpg': IMG_APPLIANCES,
  '/src/assets/images/fresh_cookware_tableware_1798463214955.jpg': IMG_COOKWARE,
  '/src/assets/images/fresh_meat_pantry_1798463217491.jpg': IMG_PANTRY,
  '/src/assets/images/product_espresso_machine_1798393066179.jpg': IMG_ESPRESSO,
  '/src/assets/images/product_lounge_chair_1798393065812.jpg': IMG_CHAIR,
  '/src/assets/images/landing_food_dining_1798398842047.jpg': IMG_FOOD,
  '/src/assets/images/food_restaurant_interior_1798463215161.jpg': IMG_INTERIOR,
  '/src/assets/images/landing_elite_atelier_1798398842182.jpg': IMG_ATELIER,
  '/src/assets/images/welcome_lifestyle_workspace_1798446961464.jpg': IMG_WORKSPACE,
  '/src/assets/images/grocery_refrigerator_1798464609598.jpg': IMG_REFRIGERATOR,
  '/src/assets/images/grocery_dishwasher_1798464607904.jpg': IMG_DISHWASHER,
  '/src/assets/images/grocery_electric_kettle_1798464608306.jpg': IMG_KETTLE,
  '/src/assets/images/grocery_stand_mixer_1798464608905.jpg': IMG_STAND_MIXER,
  '/src/assets/images/grocery_air_fryer_1798464609900.jpg': IMG_AIR_FRYER,
  '/src/assets/images/grocery_induction_hob_1798464609728.jpg': IMG_INDUCTION,
  '/src/assets/images/grocery_fresh_chicken_1798464626743.jpg': IMG_CHICKEN,
  '/src/assets/images/grocery_beef_mince_1798464627525.jpg': IMG_BEEF,
  '/src/assets/images/grocery_salmon_fillet_1798464627657.jpg': IMG_SALMON,
  '/src/assets/images/grocery_cultured_butter_1798464629626.jpg': IMG_BUTTER,
  '/src/assets/images/grocery_olive_oil_1798464627759.jpg': IMG_OLIVE_OIL,
  '/src/assets/images/grocery_knife_block_1798464629427.jpg': IMG_KNIFE_BLOCK,
  '/src/assets/images/grocery_stoneware_set_1798464648086.jpg': IMG_STONEWARE,
  '/src/assets/images/grocery_cleaning_kit_1798464648068.jpg': IMG_CLEANING,
  '/src/assets/images/grocery_counter_stool_1798464648300.jpg': IMG_STOOL,
  '/src/assets/images/grocery_smart_scale_1798464648460.jpg': IMG_SMART_SCALE,
  '/src/assets/images/grocery_spices_tea_1798466517182.jpg': IMG_SPICES_TEA,
  '/src/assets/images/grocery_dairy_milk_1798466517249.jpg': IMG_DAIRY_MILK,
  '/src/assets/images/grocery_beverages_juice_1798466517882.jpg': IMG_BEVERAGES,
  '/src/assets/images/grocery_rice_grains_1798466517875.jpg': IMG_RICE_GRAINS,
  '/src/assets/images/grocery_personal_care_1798466517786.jpg': IMG_PERSONAL_CARE,
};

export const FRESH_BANNER_IMG = IMG_FRESH;
export const FRESH_APPLIANCES_IMG = IMG_REFRIGERATOR;
export const FRESH_COOKWARE_IMG = IMG_COOKWARE;
export const FRESH_PANTRY_IMG = IMG_OLIVE_OIL;
export const FOOD_BANNER_IMG = IMG_FOOD;
export const FOOD_INTERIOR_IMG = IMG_INTERIOR;

export function resolveSuperAppImage(
  url?: string | null,
  fallbackKind: 'fresh' | 'food' | 'appliance' = 'fresh',
): string {
  if (url && MEDIA_MAP[url]) return MEDIA_MAP[url];
  if (url && (url.startsWith('https://') || url.startsWith('http://') || url.startsWith('/assets/'))) {
    return url;
  }
  if (fallbackKind === 'food') return IMG_INTERIOR;
  if (fallbackKind === 'appliance') return IMG_REFRIGERATOR;
  return IMG_FRESH;
}
