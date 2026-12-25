// Older installations minted a participant ID automatically. Retain it for withdrawal only.
import AsyncStorage from '@react-native-async-storage/async-storage';

export const getResearchId = async () => null;

export async function withdrawLegacyResearch(send) {
    const researchId = await AsyncStorage.getItem('@presence_research_id');
    if (!researchId) return false;
    await send('/api/research', { action: 'withdraw', researchId });
    await AsyncStorage.multiRemove(['@presence_research_id', '@presence_research_consented_at']);
    return true;
}
