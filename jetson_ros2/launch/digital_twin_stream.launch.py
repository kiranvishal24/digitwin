"""ROS 2 Humble launch file for Jetson Orin Nano Digital Twin streaming."""

import os
from ament_index_python.packages import get_package_share_directory
from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument, IncludeLaunchDescription
from launch.launch_description_sources import PythonLaunchDescriptionSource
from launch.substitutions import LaunchConfiguration
from launch_ros.actions import Node


def generate_launch_description() -> LaunchDescription:
    lidar_height_m = LaunchConfiguration("lidar_height_m")
    camera_height_m = LaunchConfiguration("camera_height_m")
    camera_x_offset_m = LaunchConfiguration("camera_x_offset_m")
    video_device = LaunchConfiguration("video_device")
    slam_params_file = LaunchConfiguration("slam_params_file")

    default_slam_params = os.path.join(
        os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
        "config",
        "slam_toolbox_params.yaml",
    )

    ld08_launch = IncludeLaunchDescription(
        PythonLaunchDescriptionSource(
            os.path.join(
                get_package_share_directory("ld08_driver"),
                "launch",
                "ld08.launch.py",
            )
        )
    )

    slam_launch = IncludeLaunchDescription(
        PythonLaunchDescriptionSource(
            os.path.join(
                get_package_share_directory("slam_toolbox"),
                "launch",
                "online_async_launch.py",
            )
        ),
        launch_arguments={
            "slam_params_file": slam_params_file,
            "use_sim_time": "false",
        }.items(),
    )

    return LaunchDescription(
        [
            DeclareLaunchArgument("lidar_height_m", default_value="0.22"),
            DeclareLaunchArgument("camera_height_m", default_value="0.40"),
            DeclareLaunchArgument("camera_x_offset_m", default_value="0.10"),
            DeclareLaunchArgument("video_device", default_value="/dev/video0"),
            DeclareLaunchArgument("slam_params_file", default_value=default_slam_params),
            ld08_launch,
            # Static TF: base_link -> laser_frame
            Node(
                package="tf2_ros",
                executable="static_transform_publisher",
                name="base_to_laser_tf",
                arguments=["0", "0", lidar_height_m, "0", "0", "0", "base_link", "laser_frame"],
            ),
            # Static TF: base_link -> camera_link (level 0 deg pitch/roll along +X forward)
            Node(
                package="tf2_ros",
                executable="static_transform_publisher",
                name="base_to_camera_tf",
                arguments=[
                    camera_x_offset_m,
                    "0",
                    camera_height_m,
                    "0",
                    "0",
                    "0",
                    "base_link",
                    "camera_link",
                ],
            ),
            # USB UVC Webcam locked at 640x360
            Node(
                package="v4l2_camera",
                executable="v4l2_camera_node",
                name="usb_webcam",
                parameters=[
                    {
                        "video_device": video_device,
                        "image_size": [640, 360],
                        "camera_frame_id": "camera_link",
                    }
                ],
            ),
            # 2D SLAM
            slam_launch,
            # WebSocket telemetry bridge for browser Digital Twin viewer
            Node(
                package="rosbridge_server",
                executable="rosbridge_websocket",
                name="rosbridge_websocket",
                parameters=[{"port": 9090}],
            ),
            # Lightweight MJPEG HTTP stream for webcam PiP
            Node(
                package="web_video_server",
                executable="web_video_server",
                name="web_video_server",
                parameters=[{"port": 8080}],
            ),
        ]
    )
