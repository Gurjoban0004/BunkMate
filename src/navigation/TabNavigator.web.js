/**
 * Web builds always render WebTabNavigator instead of React Navigation's native
 * TabNavigator. Keeping a web stub prevents Metro from statically bundling native
 * tab stacks and secondary screens into the initial PWA AppEntry chunk.
 */
export default function TabNavigator() {
    return null;
}
