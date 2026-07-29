import 'package:flutter/material.dart';
import 'package:lottie/lottie.dart';

/// Same Lottie used on the web login page (top-right corner).
class CliniVoiceSearchLoader extends StatelessWidget {
  const CliniVoiceSearchLoader({
    super.key,
    this.size = 112,
    this.opacity = 0.85,
  });

  final double size;
  final double opacity;

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: Opacity(
        opacity: opacity,
        child: SizedBox(
          width: size,
          height: size,
          child: Lottie.asset(
            'assets/lottie/live_chatbot.json',
            fit: BoxFit.contain,
            repeat: true,
          ),
        ),
      ),
    );
  }
}
