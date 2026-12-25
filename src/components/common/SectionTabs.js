import React from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { PAPER } from '../../theme/theme';

// Flat text tabs keep one reading baseline even when the labels wrap.
export default function SectionTabs({ options, value, onChange, label, top = 0 }) {
    return <View accessibilityRole="tablist" accessibilityLabel={label} style={{
        flexDirection:'row', gap:options.length > 3 ? 4 : 20, marginTop:top,
        borderBottomWidth:1, borderColor:PAPER.line,
    }}>
        {options.map(([key, name]) => {
            const selected = value === key;
            return <Pressable key={key} accessibilityRole="tab" accessibilityState={{selected}}
                onPress={() => { if (!selected) onChange(key); }}
                style={({pressed}) => ({
                    ...(options.length > 2 ? {flex:1} : {flexShrink:1, minWidth:50}),
                    minHeight:Platform.OS === 'android' ? 48 : 44, justifyContent:'center',
                    paddingVertical:9, opacity:pressed ? 0.6 : 1, marginBottom:-1,
                    borderBottomWidth:2.5, borderBottomColor:selected ? PAPER.ink : 'transparent',
                })}>
                <Text style={{fontSize:options.length>3 ? 13 : 15, lineHeight:20, textAlign:'center',
                    fontWeight:selected ? '700' : '500', color:selected ? PAPER.ink : PAPER.secondary}}>{name}</Text>
            </Pressable>;
        })}
    </View>;
}
